"""
Servicio local de voz para Shipit Dojo.

- STT (voz -> texto): Whisper corriendo local en Apple Silicon (mlx-whisper).
  Se le pide transcripción literal: muletillas, repeticiones y palabras mal dichas
  quedan en el texto, porque eso es justamente lo que el evaluador tiene que ver.
- TTS (texto -> voz): motores intercambiables.
    kokoro    -> red neuronal local (por defecto). Voces en español.
    macos     -> voces del sistema (`say`), más variedad de voces.
    omnivoice -> k2-fsa/OmniVoice (opcional, requiere `uv pip install omnivoice`
                 y clips de referencia en voice/voices/<nombre>.wav).

Arranque:  .venv/bin/python -m uvicorn server:app --port 8787
"""

from __future__ import annotations

import io
import os
import subprocess
import tempfile
import threading
import time
from pathlib import Path

import numpy as np
import soundfile as sf
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel

HERE = Path(__file__).parent
MODELS = HERE / "models"
VOICES_DIR = HERE / "voices"

STT_MODEL = os.environ.get("STT_MODEL", "mlx-community/whisper-large-v3-turbo")
TTS_ENGINE_DEFAULT = os.environ.get("TTS_ENGINE", "kokoro")

# Prompt inicial para Whisper: lo "acostumbra" a dejar las muletillas en el texto.
STT_PROMPT = os.environ.get(
    "STT_PROMPT",
    "Eh... hola, ¿hablo con Carolina? Eh, este, soy Matías de, de Shipit. "
    "Mmm, o sea, ¿te pillo en un buen momento? Ehh, bueno, cachai, ya.",
)

app = FastAPI(title="Shipit Dojo - voz")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

_lock = threading.Lock()  # mlx y onnx no se llevan bien con llamadas concurrentes en 8 GB
_kokoro = None
_omnivoice = None


# ---------------------------------------------------------------- utilidades


def decode_to_16k_mono(raw: bytes) -> np.ndarray:
    """Decodifica cualquier audio (webm/ogg/mp4/wav) a float32 16 kHz mono vía ffmpeg."""
    proc = subprocess.run(
        ["ffmpeg", "-nostdin", "-loglevel", "error", "-i", "pipe:0", "-f", "f32le", "-ac", "1", "-ar", "16000", "pipe:1"],
        input=raw,
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0:
        raise HTTPException(400, f"No pude decodificar el audio: {proc.stderr.decode()[:300]}")
    return np.frombuffer(proc.stdout, dtype=np.float32)


def wav_bytes(samples: np.ndarray, sr: int) -> bytes:
    buf = io.BytesIO()
    sf.write(buf, samples.astype(np.float32), sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


# ---------------------------------------------------------------- STT


@app.post("/stt")
async def stt(file: UploadFile = File(...), prompt: str | None = Form(None)):
    import mlx_whisper

    raw = await file.read()
    if not raw:
        raise HTTPException(400, "Audio vacío")
    audio = decode_to_16k_mono(raw)
    duration = len(audio) / 16000
    if duration < 0.25:
        return {"text": "", "duration": duration, "segments": []}
    t0 = time.time()
    with _lock:
        result = mlx_whisper.transcribe(
            audio,
            path_or_hf_repo=STT_MODEL,
            language="es",
            initial_prompt=prompt or STT_PROMPT,
            condition_on_previous_text=False,
            temperature=0.0,
            no_speech_threshold=0.6,
        )
    text = (result.get("text") or "").strip()
    # Whisper a veces "alucina" el prompt o frases de relleno con audio en silencio.
    if text and text in (prompt or STT_PROMPT):
        text = ""
    segments = [
        {"start": round(s["start"], 2), "end": round(s["end"], 2), "text": s["text"].strip()}
        for s in result.get("segments", [])
        if s.get("no_speech_prob", 0) < 0.8
    ]
    if segments:
        text = " ".join(s["text"] for s in segments).strip()
    return {"text": text, "duration": round(duration, 2), "segments": segments, "ms": int((time.time() - t0) * 1000)}


# ---------------------------------------------------------------- TTS


KOKORO_VOICES = {
    "female": "ef_dora",
    "male": "em_alex",
    "male_old": "em_santa",
    "female_old": "ef_dora",
}

MACOS_VOICES = {
    "female": ["Paulina", "Flo (Español (México))", "Shelley (Español (México))", "Sandy (Español (México))"],
    "male": ["Eddy (Español (México))", "Reed (Español (México))", "Rocko (Español (México))"],
    "female_old": ["Grandma (Español (México))"],
    "male_old": ["Grandpa (Español (México))"],
}


class TTSRequest(BaseModel):
    text: str
    voice: str | None = None  # nombre específico del motor, o una clave genérica (female, male, ...)
    gender: str | None = None  # "female" | "male"
    age: int | None = None
    speed: float = 1.0
    engine: str | None = None
    seed: int = 0  # para elegir voz estable por personalidad


def _voice_key(req: TTSRequest) -> str:
    g = (req.gender or "female").lower()
    old = (req.age or 35) >= 60
    return f"{g}_old" if old else g


def _get_kokoro():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro

        _kokoro = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
    return _kokoro


def tts_kokoro(req: TTSRequest) -> bytes:
    k = _get_kokoro()
    voice = req.voice if (req.voice and req.voice in k.get_voices()) else KOKORO_VOICES.get(_voice_key(req), "ef_dora")
    with _lock:
        samples, sr = k.create(req.text, voice=voice, speed=max(0.7, min(1.4, req.speed)), lang="es")
    return wav_bytes(samples, sr)


def tts_macos(req: TTSRequest) -> bytes:
    options = MACOS_VOICES.get(_voice_key(req), MACOS_VOICES["female"])
    voice = req.voice if req.voice and not req.voice.startswith(("female", "male")) else options[req.seed % len(options)]
    rate = int(185 * max(0.7, min(1.5, req.speed)))
    with tempfile.TemporaryDirectory() as td:
        aiff = Path(td) / "out.aiff"
        p = subprocess.run(["say", "-v", voice, "-r", str(rate), "-o", str(aiff), req.text], capture_output=True)
        if p.returncode != 0:
            raise HTTPException(500, f"say falló: {p.stderr.decode()[:200]}")
        wav = Path(td) / "out.wav"
        subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(aiff), "-ar", "24000", str(wav)], check=True)
        return wav.read_bytes()


def tts_omnivoice(req: TTSRequest) -> bytes:
    global _omnivoice
    try:
        import torch
        from omnivoice import OmniVoice
    except ImportError as e:  # pragma: no cover
        raise HTTPException(501, "OmniVoice no está instalado. Ver voice/README.md") from e
    if _omnivoice is None:
        _omnivoice = OmniVoice.from_pretrained("k2-fsa/OmniVoice", device_map="mps", dtype=torch.float16)
    refs = sorted(VOICES_DIR.glob(f"{_voice_key(req).split('_')[0]}*.wav"))
    if not refs:
        raise HTTPException(501, f"Falta un clip de referencia en voice/voices/ para '{_voice_key(req)}'")
    ref = refs[req.seed % len(refs)]
    ref_txt = ref.with_suffix(".txt")
    kwargs = {"ref_audio": str(ref)}
    if ref_txt.exists():
        kwargs["ref_text"] = ref_txt.read_text().strip()
    with _lock:
        audio = _omnivoice.generate(text=req.text, **kwargs)
    return wav_bytes(audio[0], 24000)


ENGINES = {"kokoro": tts_kokoro, "macos": tts_macos, "omnivoice": tts_omnivoice}


@app.post("/tts")
def tts(req: TTSRequest):
    text = req.text.strip()
    if not text:
        raise HTTPException(400, "Texto vacío")
    engine = req.engine or TTS_ENGINE_DEFAULT
    fn = ENGINES.get(engine)
    if not fn:
        raise HTTPException(400, f"Motor desconocido: {engine}")
    req.text = text
    t0 = time.time()
    data = fn(req)
    return Response(content=data, media_type="audio/wav", headers={"X-TTS-ms": str(int((time.time() - t0) * 1000)), "X-TTS-engine": engine})


@app.get("/health")
def health():
    engines = ["kokoro", "macos"]
    try:
        import omnivoice  # noqa: F401

        engines.append("omnivoice")
    except ImportError:
        pass
    return JSONResponse({"ok": True, "stt_model": STT_MODEL, "tts_default": TTS_ENGINE_DEFAULT, "tts_engines": engines})


def _warm_models():
    """Pasa audio mínimo por ambos modelos para que queden cargados en memoria."""
    with _lock:
        try:
            _get_kokoro().create("Hola.", voice="ef_dora", lang="es")
        except Exception as e:  # pragma: no cover
            print("warmup kokoro falló:", e)
        try:
            import mlx_whisper

            mlx_whisper.transcribe(np.zeros(16000, dtype=np.float32), path_or_hf_repo=STT_MODEL, language="es")
        except Exception as e:  # pragma: no cover
            print("warmup whisper falló:", e)
    print("Voz lista.")


@app.post("/warmup")
def warmup_endpoint():
    """La app lo llama al abrir la pantalla de preparación, así el primer turno no espera."""
    threading.Thread(target=_warm_models, daemon=True).start()
    return {"ok": True}


@app.on_event("startup")
def warmup():
    threading.Thread(target=_warm_models, daemon=True).start()
