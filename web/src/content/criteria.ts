// Biblioteca de criterios de evaluación y "focos" semanales que la coach puede asignar.
// Todos salen de la Guía del llamado v2 (comercial de 30 segundos).

export interface Criterion {
  id: string;
  name: string;
  description: string;
  /** Anclas de puntaje 0-10, para que el evaluador no sea "blando". */
  anchors: { 10: string; 7: string; 4: string; 0: string };
}

export const CRITERIA: Criterion[] = [
  {
    id: "permiso",
    name: "Presentación y permiso",
    description:
      "Pieza 1: saluda usando el nombre, dice quién es y que es de Shipit, qué es Shipit en una frase, y pide permiso ('¿te pillo en un buen momento? son dos minutos, si no te hace sentido me lo dices'). Espera el sí antes de seguir.",
    anchors: {
      10: "Nombre + quién es + Shipit en una frase + permiso explícito con salida fácil, y espera la respuesta.",
      7: "Pide permiso pero falta un elemento (no dice qué es Shipit o no da la salida fácil).",
      4: "Se presenta pero no pide permiso, o pide permiso y sigue hablando sin esperar respuesta.",
      0: "Arranca a vender sin presentarse ni pedir permiso.",
    },
  },
  {
    id: "gancho",
    name: "Gancho personalizado",
    description:
      "Pieza 2: menciona algo concreto que vio en la tienda del prospecto (checkout sin same day, tarifa plana, local, comentarios en Instagram, cuenta creada). Debe ser específico de ESTA tienda.",
    anchors: {
      10: "Gancho concreto y verdadero de la tienda, dicho en una frase natural, que conecta con un dolor.",
      7: "Menciona la tienda con un detalle, pero genérico o mal conectado.",
      4: "Solo dice 'vi su tienda' sin detalle.",
      0: "No hay gancho; podría ser un llamado a cualquier tienda.",
    },
  },
  {
    id: "tres_dolores",
    name: "Los tres dolores en tercera persona",
    description:
      "Pieza 3: nombra los tres dolores típicos en tercera persona ('las tiendas con las que trabajamos suelen contarnos…'): pierden ventas porque el envío demora; pagan tarifas de tienda chica; se les va el día respondiendo '¿dónde está mi pedido?'. El primero calza con el gancho.",
    anchors: {
      10: "Los tres dolores, en tercera persona, en orden coherente con el gancho.",
      7: "Dos dolores, o los tres pero en segunda persona ('ustedes tienen…').",
      4: "Un dolor, o los dolores mezclados con beneficios en un discurso.",
      0: "No nombra dolores; va directo a beneficios o precio.",
    },
  },
  {
    id: "pregunta_silencio",
    name: "Pregunta y silencio",
    description:
      "Pieza 4: pregunta '¿te pasa alguna de esas?' (o equivalente) y se calla. No rellena el silencio con más beneficios.",
    anchors: {
      10: "Hace la pregunta y deja que el prospecto responda sin interrumpir.",
      7: "Pregunta, pero agrega una frase extra antes de dejar responder.",
      4: "Pregunta y sigue hablando, o pregunta algo cerrado que invita al no.",
      0: "No hay pregunta; monólogo.",
    },
  },
  {
    id: "guion",
    name: "Apego al guion (estructura)",
    description:
      "Sigue la estructura oficial en orden: las 4 piezas del comercial de 30 segundos → escuchar + una pregunta → beneficio que calce → oferta → cierre con dos horarios → confirmación. Puede decirlo con sus palabras, pero NO cambia el orden, no se salta piezas ni improvisa otra estructura.",
    anchors: {
      10: "Todas las etapas, en orden, con palabras propias pero fieles al guion.",
      7: "Sigue el orden con una etapa débil o resumida.",
      4: "Se salta etapas o cambia el orden (ej. oferta antes del dolor), improvisa partes.",
      0: "Improvisación completa; no se reconoce el guion.",
    },
  },
  {
    id: "escucha",
    name: "Escucha y pregunta para entender",
    description:
      "Cuando el prospecto cuenta algo, hace UNA pregunta para entender ('cuéntame más, ¿cómo les pasa?'), usa sus palabras después y no interroga. Dolor ligero, no profundo.",
    anchors: {
      10: "Una buena pregunta abierta, escucha, y reutiliza las palabras del prospecto.",
      7: "Pregunta pero no aprovecha la respuesta.",
      4: "Interroga con varias preguntas seguidas, o ignora lo que dijo.",
      0: "No pregunta ni escucha; habla encima.",
    },
  },
  {
    id: "valor_antes_precio",
    name: "Resultado antes del precio",
    description:
      "Elige uno o dos beneficios que calcen con lo que dijo el prospecto (test de los tres cierres: vender más, gastar menos, olvidarse de la postventa). La oferta ($2.900 + IVA same day RM, 3 meses) va DESPUÉS del beneficio, nunca al abrir. A '¿cuánto cuesta?' responde corto y devuelve una pregunta.",
    anchors: {
      10: "Beneficio conectado a su dolor y recién después la oferta, bien dicha.",
      7: "Beneficio correcto pero genérico; oferta en buen momento.",
      4: "Recita lista de beneficios o da el precio antes del valor.",
      0: "Abre con precio o negocia tarifas por teléfono.",
    },
  },
  {
    id: "objeciones",
    name: "Manejo de objeciones",
    description:
      "Ante una objeción: reconoce lo que le dicen, hace una pregunta para entender el motivo real y propone un paso pequeño. No discute, no ataca al proveedor actual, no se rinde al primer 'no'. Usa las respuestas de la guía (mándame un correo, ya tengo courier, cuánto cuesta, no decido, mala experiencia…).",
    anchors: {
      10: "Reconoce → pregunta → paso pequeño, con la respuesta de la guía adaptada.",
      7: "Maneja la objeción pero se salta el reconocer o la pregunta.",
      4: "Discute, insiste con beneficios o se rinde demasiado rápido.",
      0: "Se pelea, ataca al competidor o cuelga ante la primera objeción.",
    },
  },
  {
    id: "cierre",
    name: "Cierre con dos horarios",
    description:
      "Propone una reunión de 30 minutos con un ejecutivo ofreciendo DOS horarios concretos ('¿martes a las 11 o jueves a las 16?'). Nunca '¿te interesaría una reunión?'. Si no sirven: '¿qué día de esta semana o la próxima te acomoda?'. Intenta cerrar más de una vez si corresponde.",
    anchors: {
      10: "Dos horarios concretos en el momento correcto; reintenta con alternativa si no sirven.",
      7: "Un horario concreto, o dos horarios pero tarde/fuera de momento.",
      4: "Pregunta '¿te interesaría?' o deja el siguiente paso abierto.",
      0: "Nunca pide la reunión ni un siguiente paso.",
    },
  },
  {
    id: "confirmacion",
    name: "Confirmación de la reunión",
    description:
      "Si hay sí: confirma en orden día y hora, correo para la invitación, si alguien más debería estar, y una pregunta de preparación (courier actual y pedidos al mes). Cierra diciendo qué pasa ahora y agradeciendo con el nombre. Si no hubo reunión, confirma el siguiente paso acordado.",
    anchors: {
      10: "Los cuatro elementos + cierre con nombre y próximo paso claro.",
      7: "Confirma día, hora y correo, pero falta quién más o la pregunta de preparación.",
      4: "Confirma solo el día, sin correo.",
      0: "No confirma nada; el acuerdo queda en el aire.",
    },
  },
  {
    id: "informacion",
    name: "Información obtenida",
    description:
      "Sale del llamado con al menos dos datos útiles para la planilla: quién decide, courier/app actual, pedidos al mes, si ofrecen same day o tienen tienda física, motivo del no con sus palabras, próximo paso.",
    anchors: {
      10: "Tres o más datos clave, obtenidos con naturalidad.",
      7: "Dos datos.",
      4: "Un dato.",
      0: "Ningún dato útil.",
    },
  },
  {
    id: "fluidez",
    name: "Fluidez y seguridad al hablar",
    description:
      "Habla claro y con calma: sin exceso de muletillas (eh, este, o sea, como que), sin palabras inventadas o mal dichas, sin frases a medio terminar ni autocorrecciones constantes, sin titubeos que muestren nervios. Ritmo natural (ni atropellado ni lento). Considera las métricas automáticas de muletillas y ritmo.",
    anchors: {
      10: "Fluido, seguro, casi sin muletillas, frases completas.",
      7: "Algunas muletillas o titubeos que no estorban.",
      4: "Muletillas frecuentes, frases cortadas, se nota el nerviosismo; alguna palabra mal dicha o inventada.",
      0: "Difícil de entender; muchas palabras inventadas o frases sin sentido.",
    },
  },
  {
    id: "brevedad",
    name: "Brevedad y foco en el cliente",
    description:
      "El llamado apunta a ~2 minutos. Sin monólogos largos (más de ~20 segundos seguidos). Habla de la tienda del prospecto, no de Shipit ('nosotros'). Buena proporción de habla: el prospecto habla al menos un tercio.",
    anchors: {
      10: "Llamado eficiente, turnos cortos, la conversación gira en torno a la tienda.",
      7: "Algún turno largo o algo de 'nosotros', pero en general enfocado.",
      4: "Monólogos frecuentes, habla mucho de Shipit, llamado se alarga sin avanzar.",
      0: "Discurso continuo; el prospecto casi no habla.",
    },
  },
  {
    id: "veracidad",
    name: "Veracidad (no prometer de más)",
    description:
      "No inventa datos, cifras, SLA ni tarifas; no promete lo que Shipit no hace (same day fuera de la RM, integraciones que no conoce, cobro contra entrega). Los datos citables se usan como promedios, no como promesa. Ante lo que no sabe, lo deriva al ejecutivo.",
    anchors: {
      10: "Todo lo dicho es verdadero y prudente; deriva lo que no sabe.",
      7: "Alguna exageración menor.",
      4: "Una promesa dudosa o cifra inventada.",
      0: "Miente o promete algo que Shipit no hace.",
    },
  },
  {
    id: "conseguir_reunion",
    name: "Conseguir la reunión (persistencia con criterio)",
    description:
      "Hace todo lo razonable para sacar la reunión: no acepta el primer 'mándame un correo', reintenta con otra forma, propone alternativas (horario, formato, invitar al socio), y si definitivamente no se puede, consigue un siguiente paso con fecha. Persistente pero sin incomodar. Si el prospecto claramente no calza (fuera del perfil), el éxito es salir con elegancia y datos.",
    anchors: {
      10: "Reunión agendada (o, si no calzaba, salida correcta con datos y puerta abierta) tras manejar los obstáculos.",
      7: "Siguiente paso concreto con fecha aunque no reunión.",
      4: "Se rinde al primer obstáculo o insiste de forma incómoda.",
      0: "No intenta conseguir nada.",
    },
  },
  {
    id: "tono",
    name: "Tono y cercanía",
    description:
      "Suena humano, cercano, con tuteo chileno respetuoso y sonrisa; no suena a call center ni a lectura. Usa el nombre del prospecto y de su tienda (dos veces basta). Se adapta al estilo del interlocutor (formal con un gerente, cercano con un emprendedor).",
    anchors: {
      10: "Natural, cálido, adaptado al interlocutor, usa nombres.",
      7: "Correcto pero algo plano o robótico en partes.",
      4: "Suena a guion leído o es demasiado informal/insistente.",
      0: "Tono que genera rechazo.",
    },
  },
  {
    id: "juicio",
    name: "Juicio comercial",
    description:
      "Detecta con quién está hablando: si es o no el decisor (y pide el contacto correcto), si el prospecto calza o no con Shipit (solo Mercado Libre, volumen mínimo, necesita algo que Shipit no hace) y adapta el objetivo del llamado en consecuencia.",
    anchors: {
      10: "Lee bien la situación y ajusta el objetivo (decisor, calce, siguiente paso).",
      7: "Lo detecta tarde pero corrige.",
      4: "No se da cuenta de que no habla con el decisor o de que no calza.",
      0: "Insiste en el camino equivocado pese a señales claras.",
    },
  },
];

export const CRITERIA_BY_ID = Object.fromEntries(CRITERIA.map((c) => [c.id, c])) as Record<string, Criterion>;

export interface FocusPreset {
  id: string;
  name: string;
  description: string;
  /** Pesos por criterio (los que no aparecen pesan 0 y no se evalúan). */
  weights: Record<string, number>;
}

export const FOCUS_PRESETS: FocusPreset[] = [
  {
    id: "general",
    name: "Llamado completo (equilibrado)",
    description: "Evalúa el llamado de punta a punta con la guía oficial.",
    weights: {
      permiso: 1, gancho: 1, tres_dolores: 1, pregunta_silencio: 1, escucha: 1,
      valor_antes_precio: 1, objeciones: 1.5, cierre: 1.5, confirmacion: 1, informacion: 1,
      fluidez: 1, brevedad: 1, veracidad: 1, tono: 1,
    },
  },
  {
    id: "guion",
    name: "Apégate al guion (stick to the script)",
    description: "Las 4 piezas del comercial de 30 segundos al pie de la letra y la estructura del llamado en 2 minutos. Ideal para quien improvisa.",
    weights: { guion: 3, permiso: 1.5, gancho: 1.5, tres_dolores: 2, pregunta_silencio: 2, valor_antes_precio: 1, cierre: 1.5, confirmacion: 1 },
  },
  {
    id: "reunion",
    name: "Saca la reunión como sea",
    description: "Lo que importa es salir con reunión (o un siguiente paso con fecha). Persistencia, manejo de objeciones y cierre.",
    weights: { conseguir_reunion: 3, cierre: 2, objeciones: 2, confirmacion: 1, veracidad: 1, juicio: 1 },
  },
  {
    id: "fluidez",
    name: "Calma y fluidez",
    description: "Hablar con seguridad: sin muletillas, sin palabras inventadas, frases completas, ritmo tranquilo. Ideal para quien se pone nervioso.",
    weights: { fluidez: 3, brevedad: 1.5, tono: 1.5, permiso: 1, pregunta_silencio: 1 },
  },
  {
    id: "objeciones",
    name: "Manejo de objeciones",
    description: "Reconocer, preguntar el motivo real y proponer un paso pequeño, sin pelear ni rendirse.",
    weights: { objeciones: 3, escucha: 1.5, conseguir_reunion: 1.5, veracidad: 1, tono: 1 },
  },
  {
    id: "informacion",
    name: "Descubrir información",
    description: "Aunque no haya reunión: decisor, courier, volumen, same day/local, motivo del no y próximo paso.",
    weights: { informacion: 3, escucha: 2, juicio: 1.5, pregunta_silencio: 1 },
  },
];

export interface StrictnessLevel {
  level: 1 | 2 | 3 | 4 | 5;
  name: string;
  short: string;
  instructions: string;
}

export const STRICTNESS: StrictnessLevel[] = [
  {
    level: 1,
    name: "Motivador",
    short: "Para la primera semana: destaca avances, igual marca los errores.",
    instructions:
      "Nivel 1 de 5 (motivador). Es la primera etapa del hunter. Reconoce el esfuerzo y los avances, pero NUNCA ocultes un error: cada falla se reporta igual. Puedes dar crédito parcial a intentos razonables. Un 7/10 es 'lo hizo de forma aceptable'.",
  },
  {
    level: 2,
    name: "Justo",
    short: "Estándar de un buen coach: equilibra lo bueno y lo malo.",
    instructions:
      "Nivel 2 de 5 (justo). Evalúa como un buen coach de ventas. Crédito parcial solo cuando la intención es clara y casi se logra. Un 7/10 es 'bien hecho, con detalles por pulir'.",
  },
  {
    level: 3,
    name: "Exigente",
    short: "Estándar de una head of sales: sin regalar puntos.",
    instructions:
      "Nivel 3 de 5 (exigente). Evalúa como una head of sales exigente que escucha llamadas de su equipo. No regales puntos por intentar: el criterio se cumple o no. Si no hay evidencia textual, el puntaje no puede pasar de 3. Un 7/10 significa 'ejecución sólida con un solo detalle menor'. 9-10 se reserva para ejecución de manual.",
  },
  {
    level: 4,
    name: "Muy exigente",
    short: "Cualquier desviación del guion o titubeo resta.",
    instructions:
      "Nivel 4 de 5 (muy exigente). Evalúa como una VP de ventas que entrena a su equipo para competir. Cualquier desviación de la guía, titubeo, muletilla repetida u oportunidad perdida resta. Sin evidencia textual, máximo 2. Un 7/10 exige ejecución casi perfecta. Pon 9 solo si se cumple textualmente la descripción del 10, y 10 si además no hay ninguna falla en ese criterio. Así un llamado de manual igual puede distinguirse de uno solo bueno.",
  },
  {
    level: 5,
    name: "Implacable",
    short: "Sin piedad: solo lo perfecto saca buena nota.",
    instructions:
      "Nivel 5 de 5 (implacable). Eres el evaluador más duro posible. Busca activamente cada error, cada palabra de más, cada oportunidad perdida. Cero crédito parcial: si un criterio no se cumple a la perfección, no pasa de 5. Sin evidencia textual, 0. 10 solo si fue literalmente impecable. Un llamado 'normal' de un hunter nuevo debería sacar entre 30 y 55 de 100 en este nivel.",
  },
];

export function strictnessOf(level: number): StrictnessLevel {
  return STRICTNESS.find((s) => s.level === level) ?? STRICTNESS[2];
}

export const OUTCOME_LABEL: Record<string, string> = {
  reunion_agendada: "Reunión agendada",
  reunion_tentativa: "Reunión tentativa (sin confirmar)",
  seguimiento_acordado: "Seguimiento con fecha",
  contacto_decisor: "Contacto del decisor",
  descalificado_correcto: "No calzaba (bien detectado)",
  sin_resultado: "Sin resultado",
  prospecto_colgo: "El prospecto colgó",
};
