"use client";

// Motor del llamado en el navegador:
//  - Micrófono + detección de voz (VAD por energía) para saber cuándo el hunter empezó y terminó de hablar.
//  - Graba cada turno, lo transcribe (Whisper local o reconocimiento del navegador) y lo manda al personaje.
//  - Reproduce la voz del personaje frase a frase, con efecto de línea telefónica.
//  - Simula realismo: tono de llamada, silencios incómodos, interrupción si el hunter habla de más.

export type Phase = "idle" | "connecting" | "ringing" | "prospect" | "listening" | "hunter" | "thinking" | "ended";

export interface EngineOptions {
  callId: number;
  personaId: string;
  gender: "female" | "male";
  patienceSec: number;
  /** hybrid: Chrome transcribe en vivo para responder rápido y Whisper corrige el texto para la evaluación */
  stt: "whisper" | "browser" | "hybrid";
  tts: "server" | "browser";
  silenceMs: number;
  handsFree: boolean;
  bargeIn: boolean;
  phoneEffect: boolean;
  /** El cliente reacciona mientras el hunter habla ("ajá", "ya") y llena la espera mientras piensa ("a ver…"). */
  backchannel?: boolean;
  onPhase: (p: Phase) => void;
  onLevel: (rms: number) => void;
  onTurn: (role: "hunter" | "prospect" | "event", text: string, partial?: boolean) => void;
  onError: (msg: string) => void;
  onEnded: (reason: "hunter_hangup" | "prospect_hangup") => void;
}

const NO_SPEECH_TIMEOUT_MS = 9000;

// Reacciones cortas del cliente. Se generan con su voz al empezar el llamado para sonar al instante.
// Solo palabras que Kokoro pronuncia bien: "mm", "ajá", "eh" y "sí" sueltos salen deformes (probado con Whisper).
const LISTEN_SOUNDS = ["Ya.", "Okey.", "Ya veo.", "Claro."];
const LISTEN_SOUNDS_FAST = ["Ya.", "Okey."];
const THINK_SOUNDS = ["A ver.", "Bueno…"];
const BC_MIN_SPEECH_MS = 2500; // el hunter tiene que llevar un rato hablando
const BC_GAP_MS = 4500; // mínimo entre reacciones
const BC_PAUSE_MIN_MS = 220; // pausa breve del hunter (respira, termina una idea)
const BC_PAUSE_MAX_MS = 520;
const THINK_AFTER_MS = 1100; // si la respuesta tarda más que esto, el cliente "piensa en voz alta"

function cleanSpoken(s: string) {
  return s
    .replace(/\[[^\]]*\]?/g, "")
    .replace(/\*[^*]*\*?/g, "")
    .replace(/\([^)]*\)?/g, "")
    .replace(/[«»"“”]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort?(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

// El reconocimiento de Chrome está en español y escribe mal las palabras en inglés que se dicen
// en un llamado ("soy CEO de Shipit" sale "soy see you de shippet"). Se corrigen las más comunes
// antes de mandárselas al cliente; Whisper igual corrige el texto completo para la evaluación.
const BRAND_FIXES: [RegExp, string][] = [
  [/\b(shippet|shippit|ship it|shipped|chip it|chipit|chipi|shipi|ship)\b/gi, "Shipit"],
  [/\b(see you|si you|si yu|sí you)\b/gi, "CEO"],
  [/\bcheck out\b/gi, "checkout"],
  [/\b(multi ?courier|multi ?curier|multi ?currier|multi ?kurier)\b/gi, "multicourier"],
];
export function fixBrandWords(text: string): string {
  return BRAND_FIXES.reduce((t, [re, to]) => t.replace(re, to), text);
}

export class CallEngine {
  private o: EngineOptions;
  private phase: Phase = "idle";
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private vadTimer: ReturnType<typeof setInterval> | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private t0 = 0;
  private noiseFloor = 0.01;
  private calibrating: number[] = [];
  // estado del turno del hunter
  private listenStartedAt = 0;
  private speechStartAt = 0;
  private lastVoiceAt = 0;
  private voiceFrames = 0;
  private speaking = false;
  private cutByImpatience = false;
  private interruptedProspect = false;
  private pttHeld = false;
  // reproducción
  private currentSource: AudioBufferSourceNode | null = null;
  private playQueue: Promise<AudioBuffer | "browser" | null>[] = [];
  private playing = false;
  private streamDone = false;
  private hangupPending = false;
  private prospectCut = false;
  private ended = false;
  private recognition: SR | null = null;
  private srText = "";
  private bargeFrames = 0;
  private turnAbort: AbortController | null = null;
  /** el cliente de este llamado habla rápido: sin pausas entre frases */
  private fastPace = false;
  private listenClips: AudioBuffer[] = [];
  private listenClipsFast: AudioBuffer[] = [];
  private thinkClips: AudioBuffer[] = [];
  private lastBcAt = 0;
  private bcEndAt = 0;
  private bcPauseChecked = false;
  private thinkTimer: ReturnType<typeof setTimeout> | null = null;
  private fillerDone: Promise<void> = Promise.resolve();

  constructor(o: EngineOptions) {
    this.o = o;
  }

  private setPhase(p: Phase) {
    this.phase = p;
    this.o.onPhase(p);
  }

  elapsed() {
    return this.t0 ? (performance.now() - this.t0) / 1000 : 0;
  }

  async connect() {
    this.setPhase("connecting");
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    this.ctx = new AudioContext();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    src.connect(this.analyser);
    this.vadTimer = setInterval(() => this.vadTick(), 50);
  }

  async dial() {
    if (!this.ctx) await this.connect();
    this.setPhase("ringing");
    const rings = 1 + Math.floor(Math.random() * 2);
    await this.ringTone(rings);
    if (this.ended) return;
    const r = await fetch(`/api/calls/${this.o.callId}/start`, { method: "POST" });
    const j = await r.json();
    if (!r.ok) {
      this.o.onError(j.error || "No se pudo iniciar el llamado");
      this.setPhase("idle");
      return;
    }
    this.t0 = performance.now();
    this.o.onTurn("prospect", j.opening);
    this.streamDone = true;
    this.hangupPending = false;
    this.setPhase("prospect");
    this.enqueueSpeech(j.opening);
    void this.drainQueue();
    if (this.o.backchannel && this.o.tts === "server") setTimeout(() => void this.loadClips(), 1500);
  }

  /** Genera las reacciones cortas con la voz de este cliente (una por una, para no atrasar sus frases). */
  private async loadClips() {
    const get = async (texts: string[]) => {
      const out: AudioBuffer[] = [];
      for (const t of texts) {
        if (this.ended) break;
        const b = await this.fetchTts(t, false);
        if (b && b !== "browser") out.push(b);
      }
      return out;
    };
    this.listenClips = await get(LISTEN_SOUNDS);
    this.thinkClips = await get(THINK_SOUNDS);
    this.listenClipsFast = await get(LISTEN_SOUNDS_FAST);
  }

  private pick(list: AudioBuffer[]) {
    return list[Math.floor(Math.random() * list.length)];
  }

  /** Suena una reacción corta encima de la llamada, sin pasar por la cola de frases. */
  private playClip(buf: AudioBuffer, gain: number): Promise<void> {
    return new Promise((resolve) => {
      if (!this.ctx) return resolve();
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      let node: AudioNode = g;
      if (this.o.phoneEffect) {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 320;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 3400;
        node.connect(hp);
        hp.connect(lp);
        node = lp;
      }
      node.connect(ctx.destination);
      src.onended = () => resolve();
      src.start();
    });
  }

  /** Mientras el hunter habla: en una pausa breve, a veces el cliente dice "ajá" / "ya". */
  private maybeListenSound(now: number, level: number, thr: number) {
    if (!this.o.backchannel || !this.speaking || this.phase !== "hunter") return;
    if (level > thr) {
      this.bcPauseChecked = false;
      return;
    }
    const pause = now - this.lastVoiceAt;
    if (this.bcPauseChecked || pause < BC_PAUSE_MIN_MS || pause > BC_PAUSE_MAX_MS) return;
    if (now - this.speechStartAt < BC_MIN_SPEECH_MS || now - this.lastBcAt < BC_GAP_MS) return;
    this.bcPauseChecked = true; // se decide una vez por pausa
    const clips = this.fastPace && this.listenClipsFast.length ? this.listenClipsFast : this.listenClips;
    if (!clips.length || Math.random() > (this.fastPace ? 0.6 : 0.45)) return;
    const clip = this.pick(clips);
    this.lastBcAt = now;
    // mientras suena (y un poco después) no se cuenta como silencio del hunter ni como su voz
    this.bcEndAt = now + clip.duration * 1000 + 250;
    void this.playClip(clip, 0.6);
  }

  /** Si la respuesta tarda, el cliente llena la espera ("a ver…") como haría una persona. */
  private armThinkSound() {
    if (this.thinkTimer) clearTimeout(this.thinkTimer);
    this.thinkTimer = null;
    if (!this.o.backchannel || !this.thinkClips.length) return;
    this.thinkTimer = setTimeout(() => {
      this.thinkTimer = null;
      if (this.ended || this.prospectCut || this.phase !== "thinking" || this.playing || this.playQueue.length) return;
      if (Math.random() > 0.55) return;
      this.fillerDone = this.playClip(this.pick(this.thinkClips), 0.85).then(() => new Promise((r) => setTimeout(r, 120)));
    }, THINK_AFTER_MS);
  }

  private cancelThinkSound() {
    if (this.thinkTimer) clearTimeout(this.thinkTimer);
    this.thinkTimer = null;
  }

  /** El hunter corta. */
  async hangup() {
    if (this.ended) return;
    this.ended = true;
    this.cancelThinkSound();
    this.stopPlayback();
    this.turnAbort?.abort();
    this.stopRecorder(true);
    this.teardown();
    this.setPhase("ended");
    await fetch(`/api/calls/${this.o.callId}/end`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "hunter_hangup" }),
    }).catch(() => {});
    this.o.onEnded("hunter_hangup");
  }

  destroy() {
    this.ended = true;
    this.stopPlayback();
    this.turnAbort?.abort();
    this.stopRecorder(true);
    this.teardown();
  }

  private teardown() {
    if (this.vadTimer) clearInterval(this.vadTimer);
    this.vadTimer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.recognition?.stop();
    setTimeout(() => this.ctx?.close().catch(() => {}), 1500);
  }

  // ───────────────────────── Pulsar para hablar ─────────────────────────
  pttDown() {
    if (this.o.handsFree || this.ended) return;
    if (this.phase === "prospect" && this.o.bargeIn) this.bargeInNow();
    if (this.phase !== "listening" && this.phase !== "hunter") return;
    this.pttHeld = true;
    if (!this.speaking) {
      this.speaking = true;
      this.speechStartAt = performance.now();
      this.lastVoiceAt = performance.now();
      this.setPhase("hunter");
    }
  }
  pttUp() {
    if (this.o.handsFree || !this.pttHeld) return;
    this.pttHeld = false;
    if (this.speaking) void this.endHunterTurn();
  }

  // ───────────────────────── Detección de voz ─────────────────────────
  private rms(): number {
    if (!this.analyser) return 0;
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }

  private threshold() {
    return Math.max(0.012, this.noiseFloor * 3);
  }

  private vadTick() {
    const level = this.rms();
    this.o.onLevel(level);
    const now = performance.now();
    const thr = this.threshold();

    if (this.phase === "prospect" && this.o.bargeIn) {
      this.bargeFrames = level > thr * 1.8 ? this.bargeFrames + 1 : 0;
      if (this.bargeFrames >= 6) this.bargeInNow();
      return;
    }

    if (this.phase !== "listening" && this.phase !== "hunter") return;

    // calibración del ruido de fondo en los primeros 600 ms de cada escucha
    if (this.phase === "listening" && now - this.listenStartedAt < 600) {
      this.calibrating.push(level);
      if (this.calibrating.length >= 10) {
        const sorted = [...this.calibrating].sort((a, b) => a - b);
        this.noiseFloor = Math.min(0.03, sorted[Math.floor(sorted.length / 2)]);
      }
      return;
    }

    const inClip = now < this.bcEndAt;
    if (this.o.handsFree) {
      if (level > thr && !inClip) {
        this.voiceFrames++;
        this.lastVoiceAt = now;
        if (!this.speaking && this.voiceFrames >= 3) {
          this.speaking = true;
          this.speechStartAt = now - 150;
          this.setPhase("hunter");
        }
      } else if (!this.speaking) {
        this.voiceFrames = 0;
      }
      if (this.speaking && now - Math.max(this.lastVoiceAt, this.bcEndAt) > this.o.silenceMs) {
        void this.endHunterTurn();
        return;
      }
      this.maybeListenSound(now, inClip ? 0 : level, thr);
    } else if (this.speaking && level > thr && !inClip) {
      this.lastVoiceAt = now;
      this.bcPauseChecked = false;
    } else if (this.speaking) {
      this.maybeListenSound(now, inClip ? 0 : level, thr);
    }

    // monólogo demasiado largo: el prospecto pierde la paciencia
    if (this.speaking && now - this.speechStartAt > this.o.patienceSec * 1000) {
      this.cutByImpatience = true;
      this.pttHeld = false;
      void this.endHunterTurn();
      return;
    }

    // silencio incómodo: el hunter no dice nada
    if (!this.speaking && this.phase === "listening" && now - this.listenStartedAt > NO_SPEECH_TIMEOUT_MS) {
      void this.sendSilence((now - this.listenStartedAt) / 1000);
    }
  }

  private bargeInNow() {
    this.cancelThinkSound();
    this.bargeFrames = 0;
    this.prospectCut = true;
    this.interruptedProspect = true;
    this.stopPlayback();
    this.turnAbort?.abort();
    this.listen();
    this.speaking = true;
    this.speechStartAt = performance.now();
    this.lastVoiceAt = performance.now();
    this.setPhase("hunter");
  }

  // ───────────────────────── Turno del hunter ─────────────────────────
  private listen() {
    if (this.ended) return;
    this.speaking = false;
    this.voiceFrames = 0;
    this.cutByImpatience = false;
    this.calibrating = [];
    this.listenStartedAt = performance.now();
    this.startRecorder();
    this.setPhase("listening");
  }

  private startRecorder() {
    if (!this.stream) return;
    this.chunks = [];
    if (this.o.stt === "browser" || this.o.stt === "hybrid") {
      this.startRecognition();
    }
    const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
    this.recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.start(250);
  }

  private stopRecorder(discard = false): Promise<Blob | null> {
    const rec = this.recorder;
    this.recorder = null;
    if (!rec || rec.state === "inactive") return Promise.resolve(null);
    return new Promise((resolve) => {
      rec.onstop = () => resolve(discard ? null : new Blob(this.chunks, { type: rec.mimeType || "audio/webm" }));
      rec.stop();
    });
  }

  private startRecognition() {
    const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) {
      // En modo rápido no es grave: se usa solo Whisper.
      if (this.o.stt === "browser") this.o.onError("Este navegador no tiene reconocimiento de voz. Usa Chrome o activa Whisper en Ajustes.");
      return;
    }
    this.srText = "";
    const r = new Ctor();
    r.lang = "es-CL";
    r.continuous = true;
    r.interimResults = true;
    const finals: string[] = [];
    let interim = "";
    r.onresult = (e) => {
      interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finals.push(res[0].transcript);
        else interim += res[0].transcript;
      }
      this.srText = (finals.join(" ") + " " + interim).trim();
    };
    r.onerror = () => {};
    // Chrome corta el reconocimiento tras un rato sin voz: mientras siga el turno, se reanuda.
    r.onend = () => {
      if (this.recognition === r && !this.ended) {
        try {
          r.start();
        } catch {}
      }
    };
    try {
      r.start();
    } catch {
      return;
    }
    this.recognition = r;
  }

  /** Toma lo que Chrome entendió hasta ahora (sin esperar el cierre) y apaga el reconocimiento. */
  private takeRecognitionNow(): string {
    const r = this.recognition;
    this.recognition = null;
    const text = fixBrandWords(this.srText.trim());
    this.srText = "";
    if (r) {
      r.onend = null;
      try {
        if (r.abort) r.abort();
        else r.stop();
      } catch {}
    }
    return text;
  }

  private async stopRecognition(): Promise<string> {
    const r = this.recognition;
    this.recognition = null;
    if (!r) return this.srText;
    await new Promise<void>((res) => {
      r.onend = () => res();
      try {
        r.stop();
      } catch {
        res();
      }
      setTimeout(res, 1200);
    });
    return this.srText;
  }

  private async sendSilence(sec: number) {
    if (this.phase !== "listening") return;
    this.setPhase("thinking");
    await this.stopRecorder(true);
    if (this.o.stt === "browser") await this.stopRecognition();
    else if (this.o.stt === "hybrid") this.takeRecognitionNow();
    this.o.onTurn("event", `(silencio de ${Math.round(sec)} s)`);
    await this.sendTurn({ text: "", t: this.elapsed(), silenceSec: sec });
  }

  private async endHunterTurn() {
    if (this.phase !== "hunter") return;
    const t = (this.speechStartAt - this.t0) / 1000;
    const dur = (Math.max(this.lastVoiceAt, this.speechStartAt) - this.speechStartAt) / 1000 + 0.2;
    const cut = this.cutByImpatience;
    const interrupted = this.interruptedProspect;
    this.interruptedProspect = false;
    this.speaking = false;
    this.setPhase("thinking");
    const fast = this.o.stt === "hybrid" ? this.takeRecognitionNow() : "";
    const blob = await this.stopRecorder();
    if (this.ended) return;
    if (fast && blob) {
      // Modo rápido: el cliente responde con lo que entendió Chrome; Whisper corre en paralelo y su
      // transcripción reemplaza ese texto en el registro (es la que usa la evaluación).
      this.o.onTurn("hunter", fast);
      let resolveIdx!: (i: number) => void;
      const savedIdx = new Promise<number>((r) => (resolveIdx = r));
      void this.whisperFix(blob, savedIdx);
      await this.sendTurn({ text: fast, t: Math.max(0, t), dur, cutByImpatience: cut, interruptedProspect: interrupted, sttPending: true }, resolveIdx);
      return;
    }
    let text = "";
    let audio: string | undefined;
    let duration = dur;
    try {
      if (this.o.stt === "browser") {
        text = await this.stopRecognition();
      } else if (blob) {
        const fd = new FormData();
        fd.append("audio", blob, "turno.webm");
        fd.append("callId", String(this.o.callId));
        const tStt = performance.now();
        const r = await fetch("/api/voice/stt", { method: "POST", body: fd });
        const j = await r.json();
        console.info(`[latencia] voz a texto ${Math.round(performance.now() - tStt)} ms`);
        if (!r.ok) throw new Error(j.error || "Error de transcripción");
        text = j.text;
        audio = j.audio;
        if (!cut) duration = Math.min(dur, j.duration || dur);
      }
    } catch (e) {
      this.o.onError(e instanceof Error ? e.message : "No se pudo transcribir");
      this.listen();
      return;
    }
    if (this.ended) return;
    if (!text.trim()) {
      // ruido o algo inaudible: se sigue escuchando
      this.listen();
      return;
    }
    this.o.onTurn("hunter", text);
    await this.sendTurn({ text, t: Math.max(0, t), dur: duration, cutByImpatience: cut, audio, interruptedProspect: interrupted });
  }

  // ───────────────────────── Respuesta del personaje ─────────────────────────
  /** Transcribe el turno con Whisper (en segundo plano) y corrige el texto guardado. */
  private async whisperFix(blob: Blob, savedIdx: Promise<number>) {
    let fix: { text?: string; audio?: string; duration?: number } = {};
    try {
      const fd = new FormData();
      fd.append("audio", blob, "turno.webm");
      fd.append("callId", String(this.o.callId));
      const tStt = performance.now();
      const r = await fetch("/api/voice/stt", { method: "POST", body: fd });
      if (r.ok) {
        const j = await r.json();
        fix = { text: j.text, audio: j.audio, duration: j.duration };
        console.info(`[latencia] Whisper (en segundo plano) ${Math.round(performance.now() - tStt)} ms`);
      }
    } catch {}
    // Aunque Whisper falle, se avisa igual para que la evaluación no quede esperando.
    const i = await Promise.race([savedIdx, new Promise<number>((r) => setTimeout(() => r(-1), 20000))]);
    if (i < 0) return;
    await fetch(`/api/calls/${this.o.callId}/fix-turn`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ i, ...fix }),
    }).catch(() => {});
  }

  private async sendTurn(
    payload: { text: string; t: number; dur?: number; silenceSec?: number; cutByImpatience?: boolean; audio?: string; interruptedProspect?: boolean; sttPending?: boolean },
    onSaved?: (i: number) => void,
  ) {
    if (this.ended) return;
    this.streamDone = false;
    this.hangupPending = false;
    this.prospectCut = false;
    this.playQueue = [];
    this.fillerDone = Promise.resolve();
    if (payload.text) this.armThinkSound();
    let buffer = "";
    let shown = "";
    let queued = 0; // frases ya enviadas a la voz en este turno
    const tSent = performance.now();
    let tFirstText = 0;
    this.turnAbort = new AbortController();
    try {
      const r = await fetch(`/api/calls/${this.o.callId}/turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: this.turnAbort.signal,
      });
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}));
        throw new Error((j as { error?: string }).error || "El cliente no respondió");
      }
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let pending = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        pending += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = pending.indexOf("\n")) >= 0) {
          const line = pending.slice(0, nl);
          pending = pending.slice(nl + 1);
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as { type: string; text?: string; hangup?: boolean; error?: string; i?: number };
          if (ev.type === "saved") {
            if (typeof ev.i === "number") onSaved?.(ev.i);
          } else if (ev.type === "delta" && ev.text) {
            if (!tFirstText) tFirstText = performance.now();
            buffer += ev.text;
            shown += ev.text;
            this.o.onTurn("prospect", cleanSpoken(shown), true);
            // frases completas → a la voz de inmediato
            let m: RegExpMatchArray | null;
            while ((m = buffer.match(/^([\s\S]*?[.!?…]+)(\s+)/))) {
              const sentence = cleanSpoken(m[1]);
              buffer = buffer.slice(m[0].length);
              if (sentence) {
                this.enqueueSpeech(sentence);
                queued++;
              }
            }
            // La primera frase del turno puede partir en una coma: así suena antes, sin esperar el punto.
            if (!queued && (m = buffer.match(/^([\s\S]{14,}?[,;:])(\s+)/))) {
              const clause = cleanSpoken(m[1]);
              buffer = buffer.slice(m[0].length);
              if (clause) {
                this.enqueueSpeech(clause);
                queued++;
              }
            }
          } else if (ev.type === "done") {
            const rest = cleanSpoken(buffer);
            if (rest) this.enqueueSpeech(rest);
            buffer = "";
            this.o.onTurn("prospect", ev.text ?? cleanSpoken(shown), false);
            this.hangupPending = !!ev.hangup;
          } else if (ev.type === "error") {
            throw new Error(ev.error || "Error del cliente simulado");
          }
        }
      }
      this.streamDone = true;
      if (tFirstText) console.info(`[latencia] Claude: primer texto ${Math.round(tFirstText - tSent)} ms`);
      if (!this.playing) void this.drainQueue();
    } catch (e) {
      if (this.ended) return;
      if (e instanceof DOMException && e.name === "AbortError") return; // el hunter interrumpió
      this.o.onError(e instanceof Error ? e.message : "Error");
      this.streamDone = true;
      this.listen();
    }
  }

  private enqueueSpeech(text: string) {
    if (this.prospectCut) return;
    if (this.phase !== "prospect") this.setPhase("prospect");
    this.playQueue.push(this.o.tts === "browser" ? Promise.resolve("browser" as const) : this.fetchTts(text));
    (this.playQueue[this.playQueue.length - 1] as Promise<unknown> & { text?: string }).text = text;
    if (!this.playing) void this.drainQueue();
  }

  private async fetchTts(text: string, readPace = true): Promise<AudioBuffer | "browser" | null> {
    try {
      const r = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, personaId: this.o.personaId, callId: this.o.callId }),
      });
      if (!r.ok) throw new Error();
      if (readPace) this.fastPace = r.headers.get("X-Pace") === "rapido";
      const ab = await r.arrayBuffer();
      return await this.ctx!.decodeAudioData(ab);
    } catch {
      return "browser";
    }
  }

  private async drainQueue() {
    if (this.playing) return;
    this.playing = true;
    let played = 0;
    while (this.playQueue.length && !this.ended && !this.prospectCut) {
      const item = this.playQueue.shift()! as Promise<AudioBuffer | "browser" | null> & { text?: string };
      const audio = await item;
      if (played === 0) {
        this.cancelThinkSound();
        await this.fillerDone;
      }
      if (this.ended || this.prospectCut) break;
      // Pausa natural entre frases (salvo que este cliente hable rápido).
      if (played++ > 0 && !this.fastPace) await new Promise((r) => setTimeout(r, 220));
      if (this.ended || this.prospectCut) break;
      if (audio === "browser") await this.speakBrowser(item.text ?? "");
      else if (audio) await this.playBuffer(audio);
    }
    this.playing = false;
    if (this.ended || this.prospectCut) return;
    if (!this.streamDone) return; // aún llegan frases
    if (this.hangupPending) {
      await this.hangupTone();
      this.ended = true;
      this.stopRecorder(true);
      this.teardown();
      this.setPhase("ended");
      this.o.onEnded("prospect_hangup");
      return;
    }
    if (this.phase === "prospect") this.listen();
  }

  private playBuffer(buf: AudioBuffer): Promise<void> {
    return new Promise((resolve) => {
      const ctx = this.ctx!;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      let node: AudioNode = src;
      if (this.o.phoneEffect) {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 320;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 3400;
        const comp = ctx.createDynamicsCompressor();
        node.connect(hp);
        hp.connect(lp);
        lp.connect(comp);
        node = comp;
      }
      node.connect(ctx.destination);
      src.onended = () => {
        if (this.currentSource === src) this.currentSource = null;
        resolve();
      };
      this.currentSource = src;
      src.start();
    });
  }

  private speakBrowser(text: string): Promise<void> {
    return new Promise((resolve) => {
      if (!("speechSynthesis" in window) || !text) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("es"));
      const pref = ["es-CL", "es-419", "es-MX", "es-US", "es-ES"];
      const femaleNames = /paulina|m[oó]nica|helena|laura|sabina|francisca|flo|sandy|shelley|female|mujer/i;
      const ranked = voices.sort((a, b) => pref.indexOf(a.lang) - pref.indexOf(b.lang));
      const byGender = ranked.filter((v) => (this.o.gender === "female" ? femaleNames.test(v.name) : !femaleNames.test(v.name)));
      u.voice = byGender[0] ?? ranked[0] ?? null;
      u.lang = u.voice?.lang ?? "es-CL";
      u.rate = 1.05;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
    });
  }

  private stopPlayback() {
    this.playQueue = [];
    try {
      this.currentSource?.stop();
    } catch {}
    this.currentSource = null;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  // ───────────────────────── Tonos ─────────────────────────
  private tone(freq: number, start: number, dur: number, gain = 0.08) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + start);
    g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.02);
    g.gain.setValueAtTime(gain, ctx.currentTime + start + dur - 0.02);
    g.gain.linearRampToValueAtTime(0, ctx.currentTime + start + dur);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + start);
    o.stop(ctx.currentTime + start + dur + 0.05);
  }

  private async ringTone(rings: number) {
    for (let i = 0; i < rings; i++) this.tone(425, i * 3, 1.0);
    await new Promise((r) => setTimeout(r, rings * 3000 - 1500 + Math.random() * 800));
  }

  private async hangupTone() {
    if (!this.ctx) return;
    for (let i = 0; i < 3; i++) this.tone(425, 0.4 + i * 0.45, 0.25, 0.07);
    await new Promise((r) => setTimeout(r, 1900));
  }
}
