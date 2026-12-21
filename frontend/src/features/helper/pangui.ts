import type { Schemas } from '../../api/client'

type Role = Schemas['StaffRole']
export type Screen = 'agenda' | 'slot' | 'reminders' | 'panel'

export interface Topic {
  id: string
  question: string
  /** Paragraphs: the answer first, then why, then what to do. */
  answer: string[]
  rule?: string
  roles: Role[]
  /** Screens where the question is suggested first. */
  screens: Screen[]
  keywords: string[]
}

const BOTH: Role[] = ['secretary', 'manager']

/** Pangui's whole knowledge: fixed answers, written from the business rules (see docs/asistente/pangui.md). */
export const TOPICS: Topic[] = [
  {
    id: 'risk',
    question: '¿Qué significa el triángulo ⚠?',
    answer: [
      'Es la marca de riesgo de inasistencia: la persona faltó 2 o más veces en los últimos 90 días.',
      'Cuentan las faltas del historial y las que se registran en la agenda. Las cancelaciones no cuentan, porque la persona avisó.',
      'Conviene recordarle su cita: aparece entre las primeras en Recordatorios.',
    ],
    rule: 'R7',
    roles: BOTH,
    screens: ['agenda', 'reminders'],
    keywords: ['riesgo', 'triangulo', 'alerta', 'falta', 'faltas', 'inasistencia', 'marca'],
  },
  {
    id: 'states',
    question: '¿Qué estados puede tener una cita?',
    answer: [
      'Una cita avanza así: agendada → confirmada → llegó → atendida. Desde agendada o confirmada también puede pasar a cancelada o a no asistió.',
      'Ningún otro cambio se permite, y "no asistió" solo se marca cuando ya llegó la hora. Por eso la app muestra solo los botones que corresponden.',
    ],
    rule: 'R1',
    roles: BOTH,
    screens: ['agenda'],
    keywords: ['estado', 'estados', 'agendada', 'confirmada', 'llego', 'atendida', 'cancelada', 'asistio'],
  },
  {
    id: 'mistake',
    question: 'Marqué una cita por error, ¿la puedo cambiar?',
    answer: [
      'Depende del estado. Una cita atendida, cancelada o marcada como no asistió ya no cambia.',
      'Así el registro es confiable: nadie puede reescribir lo que pasó.',
      'Avísale a tu jefa para que el error quede anotado. Si la persona necesita otra hora, agéndala de nuevo.',
    ],
    rule: 'R1',
    roles: ['secretary'],
    screens: ['agenda'],
    keywords: ['error', 'equivoque', 'cambiar', 'corregir', 'deshacer', 'atendida'],
  },
  {
    id: 'release',
    question: '¿Cuándo una cancelación libera el cupo?',
    answer: [
      'Solo si se cancela con 60 minutos o más de anticipación.',
      'Con menos tiempo nadie alcanza a llegar, así que esa hora se pierde y cuenta como cancelación tardía. Un "no asistió" tampoco libera cupo: la hora ya pasó.',
    ],
    rule: 'R2',
    roles: BOTH,
    screens: ['agenda', 'slot', 'panel'],
    keywords: ['cancelar', 'cancelacion', 'liberar', 'libera', 'cupo', '60', 'minutos', 'tardia'],
  },
  {
    id: 'order',
    question: '¿Por qué una persona va antes que otra en la lista?',
    answer: [
      'Primero va la prioridad clínica: Alta, luego Media y luego Baja. Entre personas con la misma prioridad, va primero quien entró antes a la lista.',
      'Cada persona muestra su prioridad y su fecha de ingreso. La prioridad la define el equipo clínico; desde la app no se cambia.',
    ],
    rule: 'R3',
    roles: BOTH,
    screens: ['slot'],
    keywords: ['orden', 'primero', 'prioridad', 'lista', 'espera', 'antes', 'alta', 'media', 'baja', 'saltar'],
  },
  {
    id: 'eligibility',
    question: '¿Por qué alguien de la lista no aparece para este cupo?',
    answer: [
      'Solo aparecen quienes esperan esa misma especialidad en ese mismo centro y no tienen otra cita a esa hora.',
      'Quien tiene una cita que choca aparece en "No elegibles para este cupo", con la cita que lo impide. Tampoco aparece quien está respondiendo otra oferta, ni quien ya fue llamado para este mismo cupo.',
    ],
    rule: 'R4',
    roles: ['secretary'],
    screens: ['slot'],
    keywords: ['aparece', 'falta', 'elegible', 'elegibles', 'especialidad', 'centro', 'choca', 'otra cita'],
  },
  {
    id: 'no-answer',
    question: '¿Qué hago si la persona no contesta o rechaza?',
    answer: [
      'Registra "No contestó" o "Rechaza atención" y el cupo pasa a la siguiente persona.',
      'La persona sigue en la lista, en su mismo lugar. Cada llamada queda en el registro de ofertas.',
    ],
    rule: 'R5',
    roles: ['secretary'],
    screens: ['slot'],
    keywords: ['contesta', 'contesto', 'rechaza', 'rechazo', 'siguiente', 'llamar', 'llamada'],
  },
  {
    id: 'opt-out',
    question: '¿Cuándo saco a alguien de la lista de espera?',
    answer: [
      'Solo cuando la persona dice explícitamente que no quiere seguir esperando.',
      'Registra "Sale de lista de espera" durante la oferta, o desde su hoja de contacto. La app pide confirmación antes.',
    ],
    roles: ['secretary'],
    screens: ['slot'],
    keywords: ['sacar', 'salir', 'sale', 'quitar', 'eliminar', 'lista'],
  },
  {
    id: 'manual',
    question: '¿Qué es "Citar de 0"?',
    answer: [
      'Es agendar el cupo liberado directamente a un paciente que elijas, sin pasar por la lista de espera.',
      'Sirve, por ejemplo, cuando el profesional pide ver a alguien en particular. La cita se crea en ese mismo box y horario.',
    ],
    roles: ['secretary'],
    screens: ['slot'],
    keywords: ['citar', 'cero', 'manual', 'agendar', 'directo'],
  },
  {
    id: 'log',
    question: '¿Se puede borrar o corregir una oferta?',
    answer: [
      'No. Cada oferta queda registrada con a quién se llamó, cuándo, quién llamó y qué respondió, y no se edita ni se borra.',
      'Es la evidencia de que el cupo se ofreció en orden. Si algo quedó mal, se anota aparte con la jefa.',
    ],
    rule: 'R5',
    roles: BOTH,
    screens: ['slot', 'panel'],
    keywords: ['borrar', 'corregir', 'editar', 'oferta', 'ofertas', 'registro', 'historial'],
  },
  {
    id: 'box',
    question: '¿Pueden dos citas usar el mismo box a la vez?',
    answer: [
      'No. Dos citas no pueden ocupar el mismo box a la misma hora.',
      'Las citas seguidas sí pueden: una que termina a las 10:30 y otra que empieza a las 10:30.',
    ],
    rule: 'R6',
    roles: BOTH,
    screens: ['agenda'],
    keywords: ['box', 'sala', 'misma hora', 'doble', 'topa'],
  },
  {
    id: 'reminders',
    question: '¿En qué orden llamo para recordar las citas?',
    answer: [
      'En el orden de la lista: primero quien tiene riesgo de inasistencia, después las citas sin confirmar, luego quien falta más en los últimos 6 meses, luego las primeras consultas y al final por hora.',
      'Cada fila dice por qué está en su lugar. Si alguien tiene varias citas ese día, recuérdale todas en una sola llamada. Cuando confirme, marca "Confirmó".',
    ],
    roles: ['secretary'],
    screens: ['reminders'],
    keywords: ['recordar', 'recordatorio', 'recordatorios', 'llamar', 'orden', 'confirmar', 'confirmo'],
  },
  {
    id: 'no-panel',
    question: '¿Por qué no veo el panel de cupos?',
    answer: [
      'El panel de cupos es de la jefa del centro: muestra cuántos cupos se recuperan y dónde se pierden horas.',
      'Lo que necesitas para trabajar, los cupos libres y sus ofertas, lo ves en la agenda y en el panel de cada cupo.',
    ],
    roles: ['secretary'],
    screens: ['agenda'],
    keywords: ['panel', 'estadisticas', 'resumen', 'jefa', 'numeros'],
  },
  {
    id: 'read-only',
    question: '¿Por qué no puedo cancelar ni ofrecer cupos?',
    answer: [
      'Porque esas acciones las registra la secretaria de admisión. Como jefa, ves la agenda, los recordatorios y el panel, sin cambiar nada.',
      'Así cada acción queda a nombre de quien la hizo.',
    ],
    roles: ['manager'],
    screens: ['agenda', 'reminders'],
    keywords: ['cancelar', 'ofrecer', 'botones', 'acciones', 'lectura', 'cambiar'],
  },
  {
    id: 'recovered',
    question: '¿Qué cuenta como cupo recuperado?',
    answer: [
      'Un cupo liberado por una cancelación a tiempo que terminó en una cita nueva, desde la lista de espera o citando de 0.',
      'El porcentaje compara los recuperados con todos los liberados del período.',
    ],
    roles: ['manager'],
    screens: ['panel'],
    keywords: ['recuperado', 'recuperados', 'liberado', 'liberados', 'porcentaje'],
  },
  {
    id: 'open',
    question: '¿Qué diferencia hay entre "por recuperar" y "sin recuperar"?',
    answer: [
      '"Por recuperar" son cupos libres cuya hora todavía no llega: aún se pueden ofrecer.',
      '"Sin recuperar" son cupos libres cuya hora ya pasó sin que nadie los tomara: esa hora se perdió.',
    ],
    roles: ['manager'],
    screens: ['panel'],
    keywords: ['recuperar', 'abierto', 'abiertos', 'pendiente', 'diferencia'],
  },
  {
    id: 'lost',
    question: '¿Qué son las horas perdidas?',
    answer: [
      'Horas de consulta que nadie usó: personas que no llegaron, cancelaciones con menos de 60 minutos y cupos liberados que no se recuperaron.',
      'El gráfico por especialidad muestra dónde se concentran. Si casi todas son "no asistió", reforzar los recordatorios es lo que más ayuda.',
    ],
    roles: ['manager'],
    screens: ['panel'],
    keywords: ['perdidas', 'perdida', 'horas', 'grafico', 'especialidad'],
  },
  {
    id: 'late',
    question: '¿Qué es una cancelación tardía?',
    answer: [
      'Una cancelación hecha con menos de 60 minutos de anticipación.',
      'No libera cupo porque nadie alcanza a llegar, así que esa hora se cuenta como perdida.',
    ],
    rule: 'R2',
    roles: ['manager'],
    screens: ['panel'],
    keywords: ['tardia', 'tarde', 'cancelacion', '60'],
  },
  {
    id: 'csv',
    question: '¿Cómo descargo el historial de ofertas?',
    answer: [
      'En el panel, al final, está el historial de ofertas. Elige el período y, si quieres, filtra por respuesta. Luego usa "Descargar CSV".',
      'El archivo abre bien en Excel, con tildes.',
    ],
    roles: ['manager'],
    screens: ['panel'],
    keywords: ['descargar', 'csv', 'excel', 'exportar', 'historial', 'ofertas'],
  },
  {
    id: 'demo',
    question: '¿Cómo pruebo la demo?',
    answer: [
      'La hora está fija en el miércoles 16-12-2026 a las 12:00. Los cupos que se pueden recuperar están en la agenda del jueves 17.',
      'El reloj del encabezado permite mover la hora, por ejemplo para cancelar 30 minutos antes de una cita, y "Restablecer datos" deja todo como al inicio.',
    ],
    roles: BOTH,
    screens: [],
    keywords: ['demo', 'probar', 'hora', 'reloj', 'restablecer', 'reiniciar', 'fecha'],
  },
]

export const FALLBACK =
  'Eso todavía no lo sé. Revisa las reglas en el README del proyecto o pregúntale a tu jefa.'

/** The screen the user is on, from the route and what is selected. */
export function screenFor(pathname: string, search: string): Screen {
  if (pathname.startsWith('/panel')) return 'panel'
  if (pathname.startsWith('/recordatorios')) return 'reminders'
  return new URLSearchParams(search).has('cupo') ? 'slot' : 'agenda'
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Topics for this role: those of the current screen first, then the rest. */
export function topicsFor(role: Role, screen: Screen): Topic[] {
  const mine = TOPICS.filter((t) => t.roles.includes(role))
  return [...mine.filter((t) => t.screens.includes(screen)), ...mine.filter((t) => !t.screens.includes(screen))]
}

const FILLER = new Set(
  'a al como con de del el en es la las le lo los me mi no o para por que se si su un una y yo'.split(' '),
)

/** Topics matching the words typed (accents, case and filler words ignored), best match first. */
export function searchTopics(role: Role, screen: Screen, query: string): Topic[] {
  const words = normalize(query)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !FILLER.has(w))
  const topics = topicsFor(role, screen)
  if (words.length === 0) return topics
  return topics
    .map((t) => {
      const haystack = normalize([t.question, ...t.keywords].join(' '))
      return { t, score: words.filter((w) => haystack.includes(w)).length }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ t }) => t)
}
