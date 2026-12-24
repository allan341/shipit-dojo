# Dojo Shipit · Entrenamiento de llamados en frío

Simulador **por voz** para que los hunters practiquen el llamado en frío (objetivo: conseguir la reunión) con clientes de eCommerce simulados, y para que la head of sales asigne tareas semanales, fije qué tan exigente es el evaluador y vea quién cumple.

- **El cliente** lo hace Claude Opus 5.5 (esfuerzo alto). Hay 18 personajes: 6 fáciles, 6 medios y 6 difíciles. Están basados en casos reales: llamadas y notas de HubSpot, bajas de clientes y los perfiles de cliente ideal. Los nombres son ficticios. Cada llamado sale con un ánimo distinto.
- **El evaluador** es otro agente, que nunca habló con el hunter. Lee la transcripción y la evalúa contra la guía del llamado (comercial de 30 segundos) y los criterios de la tarea. Tiene que citar textual cada nota y no puede regalar puntos.
- **Las tareas** las arma la head of sales: foco de la semana, exigencia (1 a 5), meta de llamados, plazo, qué clientes y un foco personal por hunter (ej. "se pone nerviosa e inventa palabras"). Cada tarea queda **hecha** o **no cumplida**.
- **La voz** corre local en el Mac. Whisper transcribe al hunter y Kokoro le da voz al cliente. No se paga por minuto ni se usa ElevenLabs.

---

## 1. Primera vez (una sola vez)

En este Mac la voz ya está instalada. En otro Mac con chip Apple:

```bash
./voice/setup.sh
```

Descarga unos 2 GB de modelos.

## 2. Poner la API key de Anthropic (paso a paso)

Sin llave la app funciona en **modo demo**: los clientes responden con reglas simples. Sirve para probar el flujo, no para entrenar.

1. Entra a **https://console.anthropic.com** con tu cuenta de trabajo.
2. Si es la primera vez, en **Settings → Billing** carga crédito y, recomendado, un **límite de gasto mensual** (ej. US$50).
3. Ve a **Settings → API Keys → Create Key**. Ponle un nombre (ej. `dojo-shipit`) y créala.
4. Haz clic en **Copy**. La llave empieza con `sk-ant-` y solo se muestra una vez.
5. Con la llave copiada, en la Terminal, dentro de la carpeta `shipit-dojo`:

   ```bash
   ./scripts/set-api-key.sh
   ```

   El script lee la llave del portapapeles y comprueba con Anthropic que funcione. Después la guarda en `web/.env.local` (con permisos solo para ti) y limpia el portapapeles. Nunca la muestra en pantalla.
6. Reinicia la app (Ctrl+C y `./start.sh`). El aviso amarillo de "Modo demo" desaparece.

**Costo estimado:** entre US$0,20 y US$0,50 por llamado de práctica (cliente + evaluación). 5 hunters × 10 llamados a la semana ≈ US$10–25 por semana.

## 3. Levantar la app

```bash
./start.sh
```

Abre **http://localhost:3000** en **Chrome**. La primera vez pide crear la cuenta de coach (nombre, correo y PIN de 4 dígitos).

`./start.sh --dev` levanta el modo desarrollo, que recarga sola al editar código.

---

## Cómo se usa

Manual paso a paso para la head of sales: [docs/manual-coach.md](docs/manual-coach.md).

**Head of sales (coach)**
1. **Usuarios**: agrega a cada hunter con su nombre y correo. La primera vez que entran, ellos crean su PIN. Si lo olvidan, se lo reinicias desde ahí mismo.
2. **Tareas → Nueva tarea**:
   - el foco de la semana (ej. "Apégate al guion" o "Saca la reunión como sea"), con criterios y pesos editables y un criterio extra opcional;
   - la **exigencia del evaluador**: Motivador, Justo, Exigente, Muy exigente o Implacable;
   - la meta (ej. 10 llamados), el plazo, si cuentan todos los llamados o solo los aprobados, y la nota mínima para aprobar;
   - con qué clientes (por dificultad o elegidos uno a uno);
   - a quién se le asigna, con un **foco personal** por persona. Si el hunter no cumple su foco, el llamado no se aprueba aunque saque buena nota.
3. **Equipo**: progreso de cada hunter por tarea (hecha, en curso o no cumplida), su promedio, sus reuniones y su punto más flojo.
4. **Cambios**: registro de actualizaciones de la app (`web/src/content/changelog.ts`, se edita al publicar una versión) y de cambios de ajustes, usuarios y tareas (se guardan solos), con un asistente para preguntar por ellos.
5. En cada llamado puedes escuchar el audio del hunter turno por turno, dejar comentarios en un momento puntual y volver a evaluarlo.

**Hunters**
1. Entran con su correo y PIN. En **Mis tareas** aprietan "Siguiente llamado" y les toca un cliente al azar.
2. Tienen una ficha de preparación con lo que se ve de la tienda (para armar el gancho) y su tarea. Aprietan **Marcar**, suena el teléfono y contesta el cliente.
3. Pueden hablar en **manos libres**: cuando se quedan en silencio un segundo, el cliente responde. También pueden usar **pulsar para hablar** con la barra espaciadora. Si hablan de más, el cliente los corta. Si se quedan callados, el cliente reacciona.
4. Al colgar llega la evaluación en 30 a 90 segundos, con:
   - la nota y el resultado del llamado;
   - cada criterio con su cita y "qué decir en vez";
   - los errores y los aciertos con el minuto en que pasaron;
   - las métricas (muletillas, quién habló más, cuándo dijo el precio);
   - lo que el cliente escondía;
   - un ejercicio para el próximo llamado.

## Usarlo desde otros computadores (importante)

El navegador solo da permiso al micrófono en `localhost` o en sitios con **https**. Por eso hoy:
- funciona en el Mac donde corre la app;
- para que otros entren desde su computador, corre `./scripts/publicar.sh`: abre un túnel de Cloudflare con https hacia este Mac (la voz y los datos siguen aquí), evita que el Mac se duerma y actualiza el **link fijo** `https://shipit-dojo.shipit-piloto.workers.dev`: un Worker de Cloudflare (`deploy/worker/`) que reenvía todo al túnel del día. Requiere `cloudflared` y una sesión de `wrangler` en la cuenta de Cloudflare (`npx wrangler login`). El túnel cambia cada vez (`logs/url-publica.txt`); el link fijo no. Si el Mac está apagado, el link fijo muestra «El Dojo está apagado». El Worker manda la IP real de cada visita con la clave `DOJO_PROXY_KEY` (en `web/.env.local` y como secreto del Worker) para que el límite de intentos de login siga siendo por persona. Por http con la IP de la red el micrófono **no** funciona.
- El login tiene bloqueo por cuenta (5 PIN malos = 10 min) y por conexión (15 intentos fallidos = 10 min).

## Ajustes (menú Ajustes, solo coach)

- **Esfuerzo del cliente**: "Alto" es la calidad más parecida a usar Opus directo. Si el cliente tarda mucho en contestar, prueba "Medio".
- **Esfuerzo del evaluador**: déjalo en Alto o más, porque no es en vivo.
- **Voz del cliente**: Kokoro (la más natural), las voces de macOS, OmniVoice (experimental) o la voz del navegador.
- **Reconocimiento de voz**: por defecto **Rápido**: Chrome transcribe mientras el hunter habla (así el cliente contesta antes; la voz pasa por el servicio de Google) y Whisper, en paralelo y local, reemplaza ese texto por uno más preciso, que es el que usa la evaluación y escucha el coach. También hay "Solo Whisper" (todo local, más lento) y "Solo navegador".
- **Silencio para cerrar el turno**: 0,9 s por defecto.
- **Reacciones del cliente mientras hablas**: en las pausas breves el cliente dice “ya”, “okey”, “ya veo” o “claro”, y si la respuesta tarda dice “a ver…” o “bueno…”. Se generan con la voz del cliente al empezar el llamado. Se evitaron “mm”, “ajá” y “eh” porque Kokoro los pronuncia mal.
- **Clientes que hablan rápido**: Nunca, A veces (1 de cada 4 llamados) o Siempre. Entrena los nervios.

## Dónde quedan los datos

- `web/data/dojo.db` guarda usuarios, tareas, llamados y evaluaciones (SQLite).
- `web/data/audio/` guarda el audio de cada turno de los hunters.
- Para respaldar, copia la carpeta `web/data/`. No va al repositorio.

## Voz: alternativas a ElevenLabs

- **Kokoro** (en uso): open source, local, 24 kHz, con voces en español. Una frase toma de 1 a 2,5 s en un M2.
- **OmniVoice (k2-fsa)**: permite clonar voces a partir de un audio de muestra (sirve para tener voces chilenas reales), pero está entrenado sobre todo en chino e inglés y su español no está confirmado. Quedó conectado como opcional:
  1. `cd voice && uv pip install --python .venv/bin/python omnivoice torch`
  2. Pon clips de 5–10 s de voces chilenas en `voice/voices/` con nombres `female_1.wav`, `male_1.wav`, `female_old_1.wav` o `male_old_1.wav` (opcional: un `.txt` con lo que se dice en cada uno). Usa solo grabaciones de personas que hayan dado su permiso.
  3. En Ajustes, elige "OmniVoice".
- Si más adelante quieren pagar por más calidad, el servicio de voz (`voice/server.py`) tiene un solo punto donde agregar otro motor.

## Estructura

```
shipit-dojo/
├── start.sh                  levanta todo
├── scripts/set-api-key.sh    guarda la API key desde el portapapeles
├── research/                 (solo local, no se publica) notas de donde salen los personajes
├── voice/                    servicio de voz local (Python): Whisper + Kokoro (+ OmniVoice opcional)
└── web/                      app (Next.js)
    └── src/
        ├── content/          personajes, guía del llamado, criterios y niveles de exigencia  ← lo más editable
        ├── lib/prompts.ts    instrucciones exactas que reciben el cliente y el evaluador
        ├── lib/callEngine.ts motor del llamado en el navegador (micrófono, turnos, voz)
        └── app/              pantallas y API
```

Para **agregar o editar personajes**, modifica `web/src/content/personas.ts`. Cada ficha tiene lo que se ve desde afuera, la personalidad, el dolor visible y el escondido, las objeciones con lo que las destraba, cuándo acepta una reunión y cuándo corta.

## Límites conocidos

- Los motivos de no cierre de HubSpot salieron de notas y correos de los vendedores, no de un conteo del campo de motivo de pérdida, porque la conexión con HubSpot no permite consultar el CRM. Ese material queda solo en local (`research/`), fuera del repo.
- Los prompts se afinaron con simulaciones de Claude en dos rondas, no con llamados reales a la API, porque no había llave. Conviene revisar los primeros 10–20 llamados reales y ajustar `web/src/content/` según lo que vean.
- El motor de voz se probó de punta a punta con un micrófono simulado. Falta probarlo con la voz de una persona y con distintos micrófonos (el nivel de detección de voz se calibra solo).
