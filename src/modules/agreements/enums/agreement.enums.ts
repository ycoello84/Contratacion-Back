/**
 * Estado del ciclo de vida de una Reunión (Acta) del Comité de Contratación.
 */
export enum MeetingStatus {
  /** Reunión planificada en calendario anual (Ej: Actas 41-50 del Excel) */
  SCHEDULED = 'SCHEDULED',
  /** Sesión en curso permitiendo agregar/editar acuerdos */
  IN_SESSION = 'IN_SESSION',
  /** Acta cerrada y firmada */
  CLOSED = 'CLOSED',
  /** Sesión suspendida o cancelada */
  CANCELLED = 'CANCELLED',
}

/**
 * Tipología funcional del acuerdo según la acción jurídica en la pestaña 'Acuerdos'.
 */
export enum ResolutionType {
  /** Aprobación del Orden del Día (Primer acuerdo obligatorio de cada reunión) */
  AGENDA_APPROVAL = 'AGENDA_APPROVAL',
  /** Aprobación definitiva del instrumento en el CC de la UEB */
  APPROVE_CONTRACT = 'APPROVE_CONTRACT',
  /** Elevación de contrato, suplemento o carta de aumento al CC de la Empresa (OFC) */
  ELEVATE_TO_COMPANY = 'ELEVATE_TO_COMPANY',
  /** Elevación del análisis de concurrencia asociado a un contrato */
  ELEVATE_CONCURRENCE = 'ELEVATE_CONCURRENCE',
  /** Aprobación de cancelación de contrato vigente o en trámite */
  CANCEL_CONTRACT = 'CANCEL_CONTRACT',
  /** Otros acuerdos generales o administrativos del Comité */
  GENERAL = 'GENERAL',
}

/**
 * Estado de cumplimiento del acuerdo (Columnas Cumplido | No Cumplido | Pendiente).
 */
export enum ResolutionStatus {
  /** Borrador o pre-agendado aún sin número oficial de acuerdo */
  DRAFT = 'DRAFT',
  /** En plazo de ejecución (Columna "Pendiente" = 1) */
  PENDING = 'PENDING',
  /** Ejecutado satisfactoriamente (Columna "Cumplido" = 1) */
  FULFILLED = 'FULFILLED',
  /** Incumplido tras vencer la fecha compromiso (Columna "No Cumplido" = 1) */
  UNFULFILLED = 'UNFULFILLED',
}

/**
 * Estado del dictamen de la Oficina Central (OFC / CC Empresa) para acuerdos elevados.
 */
export enum OfcDecisionStatus {
  /** No requiere aprobación de nivel superior (acuerdos internos de UEB) */
  NOT_APPLICABLE = 'NOT_APPLICABLE',
  /** Elevado a la Empresa y pendiente de respuesta (Verde oscuro #FF339966 en Excel) */
  PENDING_OFC = 'PENDING_OFC',
  /** Aprobado por OFC (Verde brillante #FF00FF00 + comentario Acta/Acuerdo OFC) */
  APPROVED_OFC = 'APPROVED_OFC',
  /** No aprobado por OFC (Marrón #FF993300 en Excel) */
  REJECTED_OFC = 'REJECTED_OFC',
}
