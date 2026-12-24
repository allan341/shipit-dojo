// Actualizaciones de la app (las escribe quien programa, cada vez que publica una versión).
// Los cambios hechos DENTRO de la app (ajustes, usuarios, tareas) se registran solos en la base de datos.
// Fecha en formato AAAA-MM-DD. Lo más nuevo arriba.

export interface AppChange {
  date: string;
  summary: string;
  detail?: string;
}

export const APP_CHANGES: AppChange[] = [
  {
    date: "2026-12-24",
    summary: "Link fijo para entrar al Dojo",
    detail: "Ahora se entra siempre por https://shipit-dojo.shipit-piloto.workers.dev, aunque Allan reinicie la app. Si su Mac está apagado, el link avisa «El Dojo está apagado».",
  },
  {
    date: "2026-12-24",
    summary: "El cliente entiende mejor «Shipit», «CEO» y otras palabras en inglés",
    detail: "El transcriptor rápido de Chrome escribía mal las palabras en inglés (ej. «soy CEO de Shipit» salía «soy see you de shippet») y el cliente contestaba como si no hubiera escuchado. Ahora se corrigen antes de llegar al cliente, y el cliente entiende las marcas por cómo suenan. La evaluación ya usaba el texto corregido de Whisper.",
  },
  {
    date: "2026-12-23",
    summary: "Registro de cambios y asistente para preguntar por ellos",
    detail: "Nueva pestaña Cambios (solo coach): lista las actualizaciones de la app y los cambios de ajustes, usuarios y tareas, con quién y cuándo. Tiene un asistente al que se le pregunta en palabras simples (ej. «¿cuándo se cambió la exigencia?»).",
  },
  {
    date: "2026-12-23",
    summary: "El cliente reacciona mientras el hunter habla",
    detail: "En las pausas breves del hunter, el cliente a veces dice «ya», «okey», «ya veo» o «claro», y si la respuesta tarda dice «a ver…» o «bueno…». Se puede apagar en Ajustes → Reacciones del cliente mientras hablas. Idea tomada de los modelos de voz que escuchan y hablan a la vez (PersonaPlex de NVIDIA), que no se usó porque solo habla inglés.",
  },
  {
    date: "2026-12-23",
    summary: "Publicado por internet con link https",
    detail: "Trini y los hunters entran desde su propio computador con un link. La app sigue corriendo en el Mac de Allan. Se agregó un límite de intentos por conexión en el inicio de sesión (15 fallidos = 10 minutos de espera) y el manual para la head of sales.",
  },
  {
    date: "2026-12-22",
    summary: "Clientes que hablan rápido y pausas naturales",
    detail: "Uno de cada cuatro llamados (ajustable) el cliente habla rápido y apura al hunter. Entre frases normales se agregó una pausa corta para que suene menos robótico. Se arregló el texto «Entrena» que salía con las frases pegadas en la ficha del cliente.",
  },
  {
    date: "2026-12-22",
    summary: "El cliente contesta más rápido",
    detail: "Nuevo modo de reconocimiento «Rápido»: Chrome transcribe mientras el hunter habla y Whisper corrige el texto en paralelo para la evaluación. Además, se prepara la memoria del cliente al marcar para que la primera respuesta llegue antes.",
  },
  {
    date: "2026-12-22",
    summary: "Arreglo de la evaluación",
    detail: "Algunas evaluaciones fallaban con «No se pudo evaluar este llamado» por un problema de formato. Quedó resuelto y la evaluación espera a que termine la transcripción final antes de empezar.",
  },
  {
    date: "2026-12-18",
    summary: "Primera versión del Dojo",
    detail: "18 clientes simulados (6 fáciles, 6 medios, 6 difíciles) basados en casos reales, llamado por voz, evaluador separado con exigencia ajustable, tareas semanales con foco personal por hunter, inicio de sesión con correo y PIN.",
  },
];
