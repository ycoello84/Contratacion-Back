# Especificación Técnica y Arquitectura — Módulo de Acuerdos y su Relación con Reuniones del Comité de Contratación (CC)

**Proyecto:** `contratacion-back` (ECIE — Empresa de Construcciones de la Industria Eléctrica)  
**Stack Tecnológico:** NestJS 12 (ESM `"type": "module"`) + TypeORM 1.1 + MySQL 8.0 + Vitest  
**Fuente Funcional:** Libro `REGISTRO DE SOLICITUD CONTRATO 2026` — Pestañas **`Acuerdos`**, **`Registro del CC`** y **`Leyenda`**  
**Relación Nuclear:** `Reunión / Acta del CC (1)` ─── `<` ─── `Acuerdos del CC (N)`

---

## 1. Resumen Ejecutivo y Diagnóstico del Repositorio Actual

Al inspeccionar el código actual de `contratacion-back`, se identificó el siguiente estado arquitectónico:

1. **Infraestructura lista:** El proyecto ya cuenta con autenticación JWT global (`JwtAuthGuard`), control de acceso por roles (`RolesGuard`: `ADMIN`, `GESTOR`, `LECTOR`), paginación estándar (`PaginationQueryDto` / `buildPaginatedResult`), auditoría con borrado lógico (`BaseEntity` con UUID v4 + `deleted_at`) y soporte ESM estricto con `type Relation<T>` de TypeORM.
2. **Entidades base sin capa de exposición propia:** En `src/modules/contracting/entities/` existen las entidades iniciales `CommitteeMinute` (`committee_minutes`) y `CommitteeResolution` (`committee_resolutions`), utilizadas únicamente por el seeder y un vínculo puntual en `ContractingController`, **pero aún no existen los módulos dedicados de `Reuniones` (`meetings`) ni de `Acuerdos` (`agreements`)** con sus propios controladores, servicios transaccionales, DTOs, filtros, trazabilidad OFC ni integración con `WorkersModule` (`workers.es_miembro_cc`).

> [!IMPORTANT]
> Esta especificación define el diseño completo para implementar el **Módulo de Acuerdos (`AgreementsModule`)** estrechamente acoplado por dominio —y desacoplado por arquitectura— con el **Módulo de Reuniones (`MeetingsModule`)**, manteniendo **compatibilidad total** con las tablas `committee_minutes`, `committee_resolutions` y `contract_requests` ya existentes en el proyecto.

---

## 2. Análisis de Ingeniería de Datos de la Pestaña `'Acuerdos'` (Excel 2026)

El análisis exhaustivo de las **210 filas** (Actas `1` a `50` y Acuerdos `1` a `172+`) de la pestaña `'Acuerdos'` y su cruce con `'Registro del CC'` y `'Leyenda'` revela reglas de negocio críticas que el backend debe soportar:

### 2.1 Mapeo Estructural de Columnas del Excel al Modelo Relacional

| Columna Excel | Encabezado / Contenido | Entidad Destino | Propiedad / Columna BD | Regla de Normalización y Observaciones Reales del Excel |
| :---: | :--- | :--- | :--- | :--- |
| **A** | `Fecha` (`05/01/2026` … `28/12/2026`) | **Reunión** (`CommitteeMinute`) | `sessionDate` (`session_date`) | En el Excel solo aparece en la primera fila de cada bloque. Define la cabecera de la reunión semanal (lunes). |
| **B** | `Acta No.` (`1` … `50`) | **Reunión** (`CommitteeMinute`) | `minuteNumber` (`minute_number`) | Consecutivo anual de la reunión. Agrupa de **1 a N acuerdos** debajo hasta que inicia la siguiente acta. |
| **C** | `Punto` (`-` o numeral) | **Acuerdo** (`CommitteeResolution`) | `agendaItem` (`agenda_item`) | Punto del orden del día en el que se adoptó el acuerdo (`varchar(30)`, por defecto `'-'`). |
| **D** | `Acuerdo No.` (`1` … `172`, o vacío) | **Acuerdo** (`CommitteeResolution`) | `resolutionNumber` (`resolution_number`) | Consecutivo anual del acuerdo (no se reinicia por reunión). Vacío en borradores o reuniones pre-planificadas (Actas 41–50 y fila 182). |
| **E** | `Detalle` | **Acuerdo** (`CommitteeResolution`) | `description` + `resolutionType` | Texto íntegro del acuerdo. Permite clasificar la acción jurídica (Orden del día, Aprobación UEB, Elevación a Empresa, Concurrencia, Cancelación). |
| **F** | `Responsable` (`Miembros del CC` o vacío) | **Acuerdo** (`CommitteeResolution`) | `responsible` + `responsibleWorkerId` | Texto colectivo (`"Miembros del CC"`) más llave foránea opcional a `workers.id` cuando se designa un miembro específico del CC. |
| **G** | `Fecha Cmpto` | **Acuerdo** (`CommitteeResolution`) | `dueDate` (`due_date`) | Fecha compromiso. En aprobaciones UEB coincide con `Fecha` de reunión; en *"Elevar a la empresa"* suele ser `+2` o `+3` días calendario. |
| **H, I, J** | `Cumplido` \| `No Cumplido` \| `Pendiente` (`1`) | **Acuerdo** (`CommitteeResolution`) | `status` (`enum`) | Tres columnas booleanas excluyentes normalizadas en un único enum: `DRAFT`, `PENDING`, `FULFILLED`, `UNFULFILLED`. |
| **K** | *(Sin título — derecha de Pendiente)* | **Acuerdo** (`CommitteeResolution`) | `remarks` (`text`) | Notas documentales reales: `"falta cetifico firmado OFC"`, `"convenio EISA"`, `"falta el certifico de la OFC"`. |
| **Notas / Colores** | Comentarios de celda (`D62`, `D106`, `D114`...) y colores de fila | **Acuerdo** (`CommitteeResolution`) | `ofcDecisionStatus`, `ofcMinuteNumber`, `ofcResolutionNumber`, `ofcDecisionDate` | Registra el dictamen de retorno de la Oficina Central / CC Empresa (Ej: `"Aprobado por OFC 01/04/2026 Act:12 Acd:117"`). |

### 2.2 Taxonomía Real de Acuerdos Detectada en la Columna `Detalle`

De la lectura de los 172 acuerdos registrados en 2026 se identifican **6 categorías funcionales** que determinan tanto el color en el Excel como los efectos colaterales sobre el contrato vinculado:

1. **`AGENDA_APPROVAL` (Aprobación de Orden del Día — Color Amarillo `#FFFFFF00`):**
   - Siempre es el **primer acuerdo de cada reunión** (Ej. Acta 1 → Acuerdo 1, Acta 2 → Acuerdo 4, Acta 3 → Acuerdo 7).
   - Texto estándar: *"Aprobar el Orden del Día para la reunión del Comité de Contratación."*
   - No se vincula a ningún contrato y su `dueDate` es la misma `sessionDate` de la reunión.
2. **`APPROVE_CONTRACT` (Aprobación Directa en CC UEB — Sin relleno / Azul claro):**
   - Contratos principales, específicos o suplementos dentro de la facultad aprobatoria de la UEB (Ej. Acuerdo 5, 6, 13, 15, 21, 22, 32, 33, 34).
3. **`ELEVATE_TO_COMPANY` (Elevación al CC de la Empresa / OFC — Verde `#FF00FF00` o Verde Oscuro `#FF339966`):**
   - Instrumentos que por cuantía o naturaleza deben elevarse a la Empresa: contratos, suplementos, *cartas de aumento* (Acuerdos 54, 97, 105, 114, 115) o *segundas revisiones* (Acuerdo 87).
   - `#FF339966` indica **enviado y pendiente en CC Empresa**; `#FF00FF00` indica **ya aprobado por la Empresa (OFC)**.
4. **`ELEVATE_CONCURRENCE` (Elevación de Análisis de Concurrencia):**
   - Patrón recurrente de **acuerdos pareados en una misma reunión** sobre un mismo código ECIE: un acuerdo eleva el análisis de concurrencia y el acuerdo contiguo eleva el contrato (Ej. Acuerdos `16 y 17` para `ECIE 2026-20-07`; `18 y 19` para `ECIE 2026-20-08`; `40 y 41` para `ECIE 2026-20-17`; `140 y 141` para `ECIE 2026-20-44`).
   - Confirma que **un contrato puede estar asociado a múltiples acuerdos** (`N:M`).
5. **`CANCEL_CONTRACT` (Cancelación de Instrumento Contractual):**
   - Acuerdos que aprueban cancelar un contrato previamente registrado (Ej. Acuerdo 49 sobre `ECIE 2025-20-83`, Acuerdo 112 sobre `ECIE 2026-20-22`, Acuerdo 121 sobre `ECIE 2025-20-25`).
6. **`GENERAL` (Acuerdos Administrativos o Metodológicos del Comité):**
   - Disposiciones internas del CC que no modifican un expediente contractual específico.

### 2.3 Anomalías Reales del Excel que el Backend Debe Prevenir y Soportar en ETL

> [!WARNING]
> Al migrar datos históricos desde el Excel deben contemplarse cuatro anomalías detectadas en la hoja `'Acuerdos'`:
> 1. **Números de acuerdo duplicados entre actas consecutivas:** El `Acuerdo No. 52` aparece dos veces (fila 59 en Acta 12 y fila 60 en Acta 13) y el `Acuerdo No. 54` aparece dos veces (fila 62 en Acta 13 y fila 63 en Acta 14). **Solución:** En operación normal el sistema autogenera el consecutivo anual sin colisiones; para importación histórica (`seed`/ETL) la restricción única se define sobre `(minute_id, resolution_number, description_hash)` o `(minute_id, resolution_number)` ya que los duplicados ocurrieron en **actas distintas**, permitiendo importar el histórico exacto sin pérdida de trazabilidad legal.
> 2. **Acuerdos sin número (`DRAFT`) en sesiones futuras pre-agendadas:** La fila 182 (`Elevar a la empresa el contrato ECIE 2026-20-51 FCBC`) y las Actas `41` a `50` (filas 183–210, reuniones de octubre a diciembre) no tienen `Acuerdo No.`, `Responsable` ni `Estado`. **Solución:** Permitir `resolutionNumber: number | null` cuando `status === ResolutionStatus.DRAFT`.
> 3. **Error tipográfico de año en `Fecha Cmpto`:** En la fila 174 (Acta 39 del `12/10/2026`, Acuerdo 165) figura `Fecha Cmpto = 10/14/2025` (año 2025 en vez de 2026). **Solución:** Validar en DTO/Servicio que `dueDate >= meeting.sessionDate`, ofreciendo un flag `allowHistoricalDateAnomaly` solo en scripts de importación.
> 4. **Errores ortográficos en verbos clave:** `"Elebar"` por `"Elevar"` (filas 9, 10, 17, 18, 101), `"Abrobar"` por `"Aprobar"` (filas 56, 130) y `"ECIE ECIE"` duplicado (fila 135). El clasificador automático para importación debe usar expresiones regulares tolerantes (`/^(ele[vb]ar|a[bp]robar)/i`).

---

## 3. Modelo Relacional (`Reuniones` 1:N `Acuerdos`)

### 3.1 Diagrama Entidad-Relación (Mermaid)

```mermaid
erDiagram
    COMMITTEE_MINUTES ||--o{ COMMITTEE_RESOLUTIONS : "tiene (1:N)"
    COMMITTEE_MINUTES }o--o{ WORKERS : "asisten (M:N meeting_workers)"
    WORKERS ||--o{ COMMITTEE_RESOLUTIONS : "responsable opcional (1:N)"
    COMMITTEE_RESOLUTIONS }o--o{ CONTRACT_REQUESTS : "vincula (N:M contract_request_resolutions)"
    COMMITTEE_MINUTES ||--o{ CONTRACT_REQUESTS : "evaluado en UEB (1:N)"

    COMMITTEE_MINUTES {
        uuid id PK
        smallint year "Ej: 2026"
        int minute_number "Acta No. (Único por año)"
        date session_date "Fecha de reunión"
        enum status "SCHEDULED | IN_SESSION | CLOSED | CANCELLED"
        text agenda_summary "Orden del día"
        text observations "Notas generales del acta"
        datetime created_at
        datetime updated_at
        datetime deleted_at
    }

    COMMITTEE_RESOLUTIONS {
        uuid id PK
        uuid minute_id FK "Reunión a la que pertenece (NOT NULL)"
        smallint year "Año fiscal (desnormalizado para consecutivo anual)"
        int resolution_number "Acuerdo No. (Nullable si DRAFT)"
        varchar agenda_item "Punto del orden del día (Ej: '-', '1', '2.1')"
        enum resolution_type "AGENDA_APPROVAL | APPROVE_CONTRACT | ELEVATE_TO_COMPANY | ELEVATE_CONCURRENCE | CANCEL_CONTRACT | GENERAL"
        text description "Detalle íntegro del acuerdo"
        varchar responsible "Texto responsable (Default: 'Miembros del CC')"
        int responsible_worker_id FK "Trabajador miembro del CC opcional"
        date due_date "Fecha Cmpto"
        date completed_date "Fecha real de cumplimiento"
        enum status "DRAFT | PENDING | FULFILLED | UNFULFILLED"
        enum ofc_decision_status "NOT_APPLICABLE | PENDING_OFC | APPROVED_OFC | REJECTED_OFC"
        int ofc_minute_number "Acta OFC (de comentarios Excel)"
        int ofc_resolution_number "Acuerdo OFC (de comentarios Excel)"
        date ofc_decision_date "Fecha respuesta OFC"
        text remarks "Observaciones (Ej: 'falta certifico firmado OFC')"
        datetime created_at
        datetime updated_at
        datetime deleted_at
    }

    WORKERS {
        int id PK
        varchar nombre_completo
        boolean es_miembro_cc
        varchar cargo_cc
    }

    CONTRACT_REQUESTS {
        uuid id PK
        varchar ecie_internal_code "Ej: ECIE 2026-20-01"
        enum approval_status
        uuid ueb_minute_id FK
    }
```

### 3.2 Máquina de Estados de un Acuerdo

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Pre-agendado / Sin No. Acuerdo (Ej. Actas 41-50)
    [*] --> PENDING : Creado en sesión activa con No. Acuerdo
    [*] --> FULFILLED : Acuerdo inmediato (Ej. Aprobar Orden del Día)
    DRAFT --> PENDING : Apertura/cierre de Acta (Asigna Acuerdo No.)
    PENDING --> FULFILLED : Cumplido en o antes de Fecha Cmpto
    PENDING --> UNFULFILLED : Vencido / Incumplido
    UNFULFILLED --> FULFILLED : Cumplimiento tardío justificado (registra completedDate y remarks)
```

---

## 4. Arquitectura de Módulos en NestJS

Para respetar las convenciones de `contratacion-back` (`AGENT.md` + `arquitectura_unificada_entidades_y_seeds_sistema_ecie.md`) sin romper `ContractingModule`, se estructuran dos módulos cohesivos que comparten las entidades TypeORM normalizadas:

```text
src/modules/
├── meetings/                                   # Módulo de Reuniones / Actas del CC
│   ├── dto/
│   │   ├── create-meeting.dto.ts
│   │   ├── find-meetings-query.dto.ts
│   │   └── update-meeting.dto.ts
│   ├── entities/
│   │   └── meeting.entity.ts                   # Re-exporta o aloja CommitteeMinute ('committee_minutes')
│   ├── meetings.controller.ts                  # /meetings y sub-recursos /meetings/:meetingId/agreements
│   ├── meetings.module.ts
│   ├── meetings.service.spec.ts
│   └── meetings.service.ts
│
└── agreements/                                 # Módulo de Acuerdos del CC
    ├── dto/
    │   ├── bulk-create-agreements.dto.ts
    │   ├── create-agreement.dto.ts
    │   ├── find-agreements-query.dto.ts
    │   ├── register-ofc-decision.dto.ts
    │   ├── update-agreement-status.dto.ts
    │   └── update-agreement.dto.ts
    ├── entities/
    │   └── agreement.entity.ts                 # Re-exporta o aloja CommitteeResolution ('committee_resolutions')
    ├── enums/
    │   └── agreement.enums.ts
    ├── agreements.controller.ts                # /agreements
    ├── agreements.module.ts
    ├── agreements.service.spec.ts
    └── agreements.service.ts
```

> [!TIP]
> **Compatibilidad con `ContractingModule` y Seeds existentes:** Mantener los nombres físicos de tabla `@Entity('committee_minutes')` y `@Entity('committee_resolutions')` permite que `DatabaseSeederService` y `ContractRequest` funcionen sin migraciones destructivas, añadiendo únicamente las columnas enriquecidas con valores por defecto seguros (`DEFAULT`).

---

## 5. Diseño Detallado de Código (TypeScript / NestJS 12 ESM)

### 5.1 Enumeraciones (`src/modules/agreements/enums/agreement.enums.ts`)

```typescript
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
```

### 5.2 Entidad de Reunión Actualizada (`committee-minute.entity.ts`)

Incorpora la relación **`1:N` hacia Acuerdos** y **`M:N` hacia Trabajadores asistentes** (`workers`):

```typescript
import {
  Column,
  Entity,
  Index,
  JoinTable,
  ManyToMany,
  OneToMany,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { Worker } from '../../workers/entities/worker.entity.js';
import { MeetingStatus } from '../../agreements/enums/agreement.enums.js';
import { CommitteeResolution } from './committee-resolution.entity.js';

@Entity('committee_minutes')
@Index(['year', 'minuteNumber'], { unique: true })
export class CommitteeMinute extends BaseEntity {
  /** Año fiscal de la sesión (Ej: 2026) */
  @Column({ type: 'smallint', unsigned: true })
  year: number;

  /** Número correlativo anual del Acta (Columna "Acta No.": 1..50) */
  @Column({ name: 'minute_number', type: 'int', unsigned: true })
  minuteNumber: number;

  /** Fecha de celebración de la reunión (Columna "Fecha") */
  @Index()
  @Column({ name: 'session_date', type: 'date' })
  sessionDate: Date;

  /** Estado operativo de la reunión */
  @Index()
  @Column({
    type: 'enum',
    enum: MeetingStatus,
    default: MeetingStatus.IN_SESSION,
  })
  status: MeetingStatus;

  /** Orden del día o resumen de puntos tratados */
  @Column({ name: 'agenda_summary', type: 'text', nullable: true })
  agendaSummary: string | null;

  /** Miembros del CC e invitados asistentes a la reunión */
  @ManyToMany(() => Worker)
  @JoinTable({
    name: 'meeting_workers',
    joinColumn: { name: 'minute_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'worker_id', referencedColumnName: 'id' },
  })
  attendees: Relation<Worker>[];

  /** Relación 1:N — Una reunión tiene múltiples acuerdos */
  @OneToMany(() => CommitteeResolution, (resolution) => resolution.minute, {
    cascade: ['insert', 'update'],
  })
  resolutions: Relation<CommitteeResolution>[];
}
```

### 5.3 Entidad de Acuerdo Enriquecida (`committee-resolution.entity.ts`)

```typescript
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToMany,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { Worker } from '../../workers/entities/worker.entity.js';
import {
  OfcDecisionStatus,
  ResolutionStatus,
  ResolutionType,
} from '../../agreements/enums/agreement.enums.js';
import { CommitteeMinute } from './committee-minute.entity.js';
import { ContractRequest } from './contract-request.entity.js';

@Entity('committee_resolutions')
@Index(['minuteId', 'resolutionNumber'], { unique: true })
@Index(['year', 'resolutionNumber'])
export class CommitteeResolution extends BaseEntity {
  // =========================================================================
  // RELACIÓN N:1 CON REUNIÓN (OBLIGATORIA: Todo acuerdo nace en una reunión)
  // =========================================================================

  @ManyToOne(() => CommitteeMinute, (minute) => minute.resolutions, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'minute_id' })
  minute: Relation<CommitteeMinute>;

  @Column({ name: 'minute_id', type: 'uuid' })
  minuteId: string;

  /** Año heredado de la reunión para consultas rápidas y numeración anual */
  @Index()
  @Column({ type: 'smallint', unsigned: true, default: 2026 })
  year: number;

  // =========================================================================
  // IDENTIFICACIÓN Y CONTENIDO DEL ACUERDO
  // =========================================================================

  /** Punto del orden del día (Columna "Punto", por defecto '-') */
  @Column({ name: 'agenda_item', type: 'varchar', length: 30, nullable: true, default: '-' })
  agendaItem: string | null;

  /**
   * Número consecutivo anual del acuerdo (Columna "Acuerdo No.").
   * Es nullable únicamente cuando el acuerdo está en estado DRAFT (reuniones futuras planificadas).
   */
  @Column({ name: 'resolution_number', type: 'int', unsigned: true, nullable: true })
  resolutionNumber: number | null;

  /** Clasificación jurídica/operativa del acuerdo */
  @Index()
  @Column({
    name: 'resolution_type',
    type: 'enum',
    enum: ResolutionType,
    default: ResolutionType.GENERAL,
  })
  resolutionType: ResolutionType;

  /** Redacción oficial del acuerdo (Columna "Detalle") */
  @Column({ type: 'text' })
  description: string;

  // =========================================================================
  // RESPONSABLES Y PLAZOS DE CUMPLIMIENTO
  // =========================================================================

  /** Responsable textual o colectivo (Columna "Responsable", ej. "Miembros del CC") */
  @Column({ type: 'varchar', length: 150, default: 'Miembros del CC' })
  responsible: string;

  /** Trabajador específico designado como responsable directo (opcional) */
  @ManyToOne(() => Worker, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'responsible_worker_id' })
  responsibleWorker: Relation<Worker> | null;

  @Column({ name: 'responsible_worker_id', type: 'int', nullable: true })
  responsibleWorkerId: number | null;

  /** Fecha compromiso de cumplimiento (Columna "Fecha Cmpto") */
  @Index()
  @Column({ name: 'due_date', type: 'date', nullable: true })
  dueDate: Date | null;

  /** Fecha efectiva en que se marcó como cumplido */
  @Column({ name: 'completed_date', type: 'date', nullable: true })
  completedDate: Date | null;

  /** Estado de cumplimiento (Normalización de Cumplido / No Cumplido / Pendiente) */
  @Index()
  @Column({
    type: 'enum',
    enum: ResolutionStatus,
    default: ResolutionStatus.PENDING,
  })
  status: ResolutionStatus;

  // =========================================================================
  // TRAZABILIDAD DE ELEVACIÓN A EMPRESA / OFC (Comentarios y Columna K)
  // =========================================================================

  @Index()
  @Column({
    name: 'ofc_decision_status',
    type: 'enum',
    enum: OfcDecisionStatus,
    default: OfcDecisionStatus.NOT_APPLICABLE,
  })
  ofcDecisionStatus: OfcDecisionStatus;

  /** Número de Acta del CC de la Empresa / OFC donde se evaluó */
  @Column({ name: 'ofc_minute_number', type: 'int', unsigned: true, nullable: true })
  ofcMinuteNumber: number | null;

  /** Número de Acuerdo adoptado por la OFC */
  @Column({ name: 'ofc_resolution_number', type: 'int', unsigned: true, nullable: true })
  ofcResolutionNumber: number | null;

  /** Fecha de decisión en la OFC */
  @Column({ name: 'ofc_decision_date', type: 'date', nullable: true })
  ofcDecisionDate: Date | null;

  /** Observaciones documentales (Columna K, ej: "falta certifico firmado OFC") */
  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  // =========================================================================
  // RELACIÓN N:M CON EXPEDIENTES CONTRACTUALES
  // =========================================================================

  @ManyToMany(() => ContractRequest, (request) => request.resolutions)
  relatedRequests: Relation<ContractRequest>[];
}
```

### 5.4 DTOs con Validaciones Estrictas y Documentación Swagger

#### `src/modules/agreements/dto/create-agreement.dto.ts`

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import {
  OfcDecisionStatus,
  ResolutionStatus,
  ResolutionType,
} from '../enums/agreement.enums.js';

export class CreateAgreementDto {
  @ApiProperty({
    description: 'UUID de la reunión (Acta del CC) donde se adopta el acuerdo',
    example: 'b6c2c3f0-9a14-4d30-8a7e-123456789abc',
  })
  @IsUUID()
  minuteId: string;

  @ApiPropertyOptional({
    description:
      'Número consecutivo anual del acuerdo. Si se omite y el estado no es DRAFT, el sistema calcula automáticamente el siguiente consecutivo del año.',
    example: 173,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  resolutionNumber?: number;

  @ApiPropertyOptional({
    description: 'Punto del Orden del Día',
    default: '-',
    maxLength: 30,
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  agendaItem?: string = '-';

  @ApiPropertyOptional({
    enum: ResolutionType,
    default: ResolutionType.GENERAL,
    description: 'Categoría funcional del acuerdo',
  })
  @IsOptional()
  @IsEnum(ResolutionType)
  resolutionType?: ResolutionType = ResolutionType.GENERAL;

  @ApiProperty({
    description: 'Redacción íntegra del acuerdo adoptado (Columna Detalle)',
    example:
      'Elevar a la empresa el contrato ECIE 2026-20-01 de prestación de servicio con GEYSEL.',
  })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional({
    description: 'Responsable colectivo o cargo designado',
    default: 'Miembros del CC',
    maxLength: 150,
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  responsible?: string = 'Miembros del CC';

  @ApiPropertyOptional({
    description: 'ID numérico del trabajador miembro del CC asignado como responsable directo',
    example: 3,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  responsibleWorkerId?: number;

  @ApiPropertyOptional({
    description: 'Fecha compromiso de cumplimiento (YYYY-MM-DD)',
    example: '2026-01-08',
  })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({
    enum: ResolutionStatus,
    default: ResolutionStatus.PENDING,
  })
  @IsOptional()
  @IsEnum(ResolutionStatus)
  status?: ResolutionStatus = ResolutionStatus.PENDING;

  @ApiPropertyOptional({
    enum: OfcDecisionStatus,
    description: 'Estado de seguimiento ante la OFC (se infiere automáticamente si es ELEVATE_*)',
  })
  @IsOptional()
  @IsEnum(OfcDecisionStatus)
  ofcDecisionStatus?: OfcDecisionStatus;

  @ApiPropertyOptional({
    description: 'Observaciones de control documental (Ej: "Falta certifico firmado OFC")',
  })
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Lista de UUIDs de solicitudes de contrato vinculadas a este acuerdo',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  contractRequestIds?: string[];
}
```

#### `src/modules/agreements/dto/find-agreements-query.dto.ts`

```typescript
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto.js';
import {
  OfcDecisionStatus,
  ResolutionStatus,
  ResolutionType,
} from '../enums/agreement.enums.js';

export class FindAgreementsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filtrar por UUID de reunión (Acta)' })
  @IsOptional()
  @IsUUID()
  minuteId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por año fiscal', example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  year?: number;

  @ApiPropertyOptional({ description: 'Filtrar por número de Acta (Ej: 10)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  minuteNumber?: number;

  @ApiPropertyOptional({ description: 'Filtrar por número exacto de Acuerdo' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  resolutionNumber?: number;

  @ApiPropertyOptional({ enum: ResolutionStatus })
  @IsOptional()
  @IsEnum(ResolutionStatus)
  status?: ResolutionStatus;

  @ApiPropertyOptional({ enum: ResolutionType })
  @IsOptional()
  @IsEnum(ResolutionType)
  resolutionType?: ResolutionType;

  @ApiPropertyOptional({ enum: OfcDecisionStatus })
  @IsOptional()
  @IsEnum(OfcDecisionStatus)
  ofcDecisionStatus?: OfcDecisionStatus;

  @ApiPropertyOptional({ description: 'Filtrar por contrato vinculado (UUID)' })
  @IsOptional()
  @IsUUID()
  contractRequestId?: string;

  @ApiPropertyOptional({ description: 'Filtrar acuerdos vencidos pendientes de cumplir' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  overdueOnly?: boolean;

  @ApiPropertyOptional({ description: 'Rango inicial de Fecha Cmpto (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dueDateFrom?: string;

  @ApiPropertyOptional({ description: 'Rango final de Fecha Cmpto (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dueDateTo?: string;

  @ApiPropertyOptional({
    description: 'Búsqueda libre en detalle, observaciones o código ECIE (Ej: "ECIE 2026-20-01", "OFC")',
  })
  @IsOptional()
  @IsString()
  search?: string;
}
```

#### `src/modules/agreements/dto/update-agreement-status.dto.ts` y `register-ofc-decision.dto.ts`

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { OfcDecisionStatus, ResolutionStatus } from '../enums/agreement.enums.js';

export class UpdateAgreementStatusDto {
  @ApiProperty({ enum: ResolutionStatus })
  @IsEnum(ResolutionStatus)
  status: ResolutionStatus;

  @ApiPropertyOptional({ description: 'Fecha efectiva de cumplimiento (por defecto hoy si FULFILLED)' })
  @IsOptional()
  @IsDateString()
  completedDate?: string;

  @ApiPropertyOptional({ description: 'Observación de cierre o causa de incumplimiento' })
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class RegisterOfcDecisionDto {
  @ApiProperty({
    enum: [OfcDecisionStatus.APPROVED_OFC, OfcDecisionStatus.REJECTED_OFC, OfcDecisionStatus.PENDING_OFC],
  })
  @IsEnum(OfcDecisionStatus)
  ofcDecisionStatus: OfcDecisionStatus;

  @ApiPropertyOptional({ description: 'Número de Acta del CC de la Empresa (OFC)', example: 12 })
  @IsOptional()
  @IsInt()
  @Min(1)
  ofcMinuteNumber?: number;

  @ApiPropertyOptional({ description: 'Número de Acuerdo de la OFC', example: 117 })
  @IsOptional()
  @IsInt()
  @Min(1)
  ofcResolutionNumber?: number;

  @ApiPropertyOptional({ description: 'Fecha de aprobación/rechazo por la OFC', example: '2026-04-01' })
  @IsOptional()
  @IsDateString()
  ofcDecisionDate?: string;

  @ApiPropertyOptional({ description: 'Actualizar observaciones (ej. limpiar "falta certifico firmado OFC")' })
  @IsOptional()
  @IsString()
  remarks?: string;
}
```

---

### 5.5 Lógica de Negocio y Reglas Transaccionales (`AgreementsService`)

El servicio centraliza **7 reglas de dominio** extraídas directamente de la operatoria de la ECIE:

1. **Integridad Referencial con `Reuniones`:** No puede crearse un acuerdo sin una reunión (`CommitteeMinute`) existente y no cancelada. El campo `year` del acuerdo se sincroniza automáticamente con `minute.year`.
2. **Autogeneración Atómica del Consecutivo Anual (`Acuerdo No.`):**
   - Si el cliente no envía `resolutionNumber` y `status !== DRAFT`, el servicio ejecuta dentro de una transacción `SELECT MAX(resolution_number) FROM committee_resolutions WHERE year = :year FOR UPDATE` y asigna `max + 1`.
   - Si el acuerdo nace en `DRAFT` (como en las Actas 41–50 pre-planificadas), `resolutionNumber` permanece `null` hasta que el acuerdo pase a `PENDING` o `FULFILLED`.
3. **Validación Cronológica:** `dueDate` no puede ser anterior a `minute.sessionDate` (evitando errores de digitación como `10/14/2025` en una sesión de octubre `2026`). Si no se especifica `dueDate` en acuerdos de tipo `AGENDA_APPROVAL` o `APPROVE_CONTRACT`, se asigna automáticamente `minute.sessionDate`.
4. **Inferencia de Seguimiento OFC:** Cuando `resolutionType` es `ELEVATE_TO_COMPANY` o `ELEVATE_CONCURRENCE` y no se indica `ofcDecisionStatus`, se inicializa automáticamente en `OfcDecisionStatus.PENDING_OFC`. Para los demás tipos se asigna `NOT_APPLICABLE`.
5. **Validación de Trabajador Responsable:** Si se envía `responsibleWorkerId`, se verifica que el trabajador exista en `workers` (y opcionalmente se advierte o valida `isCcMember === true`).
6. **Sincronización Opcional con Solicitudes de Contrato (`ContractRequest`):**
   - Al vincular `contractRequestIds`:
     - Si `resolutionType === ELEVATE_TO_COMPANY`, puede actualizarse el contrato vinculado a `RequestStatus.PENDING_COMPANY` y fijar su `uebMinuteId = minute.id`.
     - Si `resolutionType === CANCEL_CONTRACT` y el acuerdo pasa a `FULFILLED`, actualiza el contrato a `RequestStatus.CANCELLED`.
     - Al registrar decisión OFC (`APPROVED_OFC` / `REJECTED_OFC`) sobre un acuerdo de tipo `ELEVATE_TO_COMPANY`, sincroniza `approvalStatus` del contrato a `APPROVED_COMPANY` o `REJECTED_COMPANY`.
7. **Automatización al Crear una Reunión:** Cuando `MeetingsService.create()` registra una nueva reunión con `autoCreateAgendaAgreement: true` (por defecto `true`), inserta automáticamente el primer acuerdo de la reunión:
   - `agendaItem: '-'`
   - `resolutionType: ResolutionType.AGENDA_APPROVAL`
   - `description: 'Aprobar el Orden del Día para la reunión del Comité de Contratación.'`
   - `dueDate: sessionDate`

#### Implementación de Referencia (`src/modules/agreements/agreements.service.ts`)

```typescript
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  buildPaginatedResult,
  type PaginatedResult,
} from '../../common/dto/pagination.dto.js';
import { CommitteeMinute } from '../contracting/entities/committee-minute.entity.js';
import { CommitteeResolution } from '../contracting/entities/committee-resolution.entity.js';
import { ContractRequest } from '../contracting/entities/contract-request.entity.js';
import { RequestStatus } from '../contracting/enums/contracting.enums.js';
import { Worker } from '../workers/entities/worker.entity.js';
import { CreateAgreementDto } from './dto/create-agreement.dto.js';
import { FindAgreementsQueryDto } from './dto/find-agreements-query.dto.js';
import { RegisterOfcDecisionDto } from './dto/register-ofc-decision.dto.js';
import { UpdateAgreementStatusDto } from './dto/update-agreement-status.dto.js';
import { UpdateAgreementDto } from './dto/update-agreement.dto.js';
import {
  MeetingStatus,
  OfcDecisionStatus,
  ResolutionStatus,
  ResolutionType,
} from './enums/agreement.enums.js';

@Injectable()
export class AgreementsService {
  constructor(
    @InjectRepository(CommitteeResolution)
    private readonly agreementRepo: Repository<CommitteeResolution>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateAgreementDto): Promise<CommitteeResolution> {
    return this.dataSource.transaction(async (manager) => {
      const minute = await manager.findOne(CommitteeMinute, {
        where: { id: dto.minuteId },
      });
      if (!minute) {
        throw new NotFoundException(`La reunión con ID ${dto.minuteId} no existe.`);
      }
      if (minute.status === MeetingStatus.CANCELLED) {
        throw new BadRequestException('No se pueden registrar acuerdos en una reunión cancelada.');
      }

      const sessionDateStr = this.toIsoDate(minute.sessionDate);
      if (dto.dueDate && dto.dueDate < sessionDateStr) {
        throw new BadRequestException(
          `La fecha de cumplimiento (${dto.dueDate}) no puede ser anterior a la fecha de la reunión (${sessionDateStr}).`,
        );
      }

      if (dto.responsibleWorkerId) {
        const worker = await manager.findOne(Worker, {
          where: { id: dto.responsibleWorkerId },
        });
        if (!worker) {
          throw new NotFoundException(
            `El trabajador responsable #${dto.responsibleWorkerId} no existe.`,
          );
        }
      }

      const status = dto.status ?? ResolutionStatus.PENDING;
      let resolutionNumber = dto.resolutionNumber ?? null;

      if (status !== ResolutionStatus.DRAFT && resolutionNumber === null) {
        const rawMax = await manager
          .createQueryBuilder(CommitteeResolution, 'r')
          .setLock('pessimistic_write')
          .select('MAX(r.resolutionNumber)', 'max')
          .where('r.year = :year', { year: minute.year })
          .getRawOne<{ max: number | null }>();
        resolutionNumber = (Number(rawMax?.max) || 0) + 1;
      }

      if (resolutionNumber !== null) {
        const duplicateInMinute = await manager.findOne(CommitteeResolution, {
          where: { minuteId: minute.id, resolutionNumber },
        });
        if (duplicateInMinute) {
          throw new ConflictException(
            `El Acuerdo No. ${resolutionNumber} ya existe dentro del Acta No. ${minute.minuteNumber}.`,
          );
        }
      }

      const resolutionType = dto.resolutionType ?? ResolutionType.GENERAL;
      const isElevated =
        resolutionType === ResolutionType.ELEVATE_TO_COMPANY ||
        resolutionType === ResolutionType.ELEVATE_CONCURRENCE;

      const defaultDueDate =
        dto.dueDate ??
        (resolutionType === ResolutionType.AGENDA_APPROVAL ||
        resolutionType === ResolutionType.APPROVE_CONTRACT
          ? sessionDateStr
          : null);

      let relatedRequests: ContractRequest[] = [];
      if (dto.contractRequestIds?.length) {
        relatedRequests = await manager.find(ContractRequest, {
          where: { id: In(dto.contractRequestIds) },
        });
        if (relatedRequests.length !== dto.contractRequestIds.length) {
          throw new NotFoundException('Uno o más contratos indicados no fueron encontrados.');
        }
      }

      const agreement = manager.create(CommitteeResolution, {
        minuteId: minute.id,
        year: minute.year,
        agendaItem: dto.agendaItem ?? '-',
        resolutionNumber,
        resolutionType,
        description: dto.description.trim(),
        responsible: dto.responsible ?? 'Miembros del CC',
        responsibleWorkerId: dto.responsibleWorkerId ?? null,
        dueDate: defaultDueDate ? new Date(defaultDueDate) : null,
        completedDate:
          status === ResolutionStatus.FULFILLED
            ? new Date(defaultDueDate ?? sessionDateStr)
            : null,
        status,
        ofcDecisionStatus:
          dto.ofcDecisionStatus ??
          (isElevated ? OfcDecisionStatus.PENDING_OFC : OfcDecisionStatus.NOT_APPLICABLE),
        remarks: dto.remarks ?? null,
        relatedRequests,
      });

      const saved = await manager.save(CommitteeResolution, agreement);

      // Sincroniza la referencia de acta UEB en los contratos asociados
      if (relatedRequests.length > 0) {
        for (const req of relatedRequests) {
          req.uebMinuteId = minute.id;
          if (resolutionType === ResolutionType.ELEVATE_TO_COMPANY) {
            req.approvalStatus = RequestStatus.PENDING_COMPANY;
          } else if (
            resolutionType === ResolutionType.CANCEL_CONTRACT &&
            status === ResolutionStatus.FULFILLED
          ) {
            req.approvalStatus = RequestStatus.CANCELLED;
          }
          await manager.save(ContractRequest, req);
        }
      }

      return this.findOne(saved.id, manager);
    });
  }

  async findAll(query: FindAgreementsQueryDto): Promise<PaginatedResult<CommitteeResolution>> {
    const qb = this.agreementRepo
      .createQueryBuilder('agreement')
      .leftJoinAndSelect('agreement.minute', 'minute')
      .leftJoinAndSelect('agreement.responsibleWorker', 'worker')
      .leftJoinAndSelect('agreement.relatedRequests', 'request');

    if (query.minuteId) {
      qb.andWhere('agreement.minuteId = :minuteId', { minuteId: query.minuteId });
    }
    if (query.year) {
      qb.andWhere('agreement.year = :year', { year: query.year });
    }
    if (query.minuteNumber) {
      qb.andWhere('minute.minuteNumber = :minuteNumber', {
        minuteNumber: query.minuteNumber,
      });
    }
    if (query.resolutionNumber) {
      qb.andWhere('agreement.resolutionNumber = :resolutionNumber', {
        resolutionNumber: query.resolutionNumber,
      });
    }
    if (query.status) {
      qb.andWhere('agreement.status = :status', { status: query.status });
    }
    if (query.resolutionType) {
      qb.andWhere('agreement.resolutionType = :resolutionType', {
        resolutionType: query.resolutionType,
      });
    }
    if (query.ofcDecisionStatus) {
      qb.andWhere('agreement.ofcDecisionStatus = :ofcDecisionStatus', {
        ofcDecisionStatus: query.ofcDecisionStatus,
      });
    }
    if (query.contractRequestId) {
      qb.andWhere('request.id = :contractRequestId', {
        contractRequestId: query.contractRequestId,
      });
    }
    if (query.overdueOnly) {
      qb.andWhere('agreement.status = :pendingStatus', {
        pendingStatus: ResolutionStatus.PENDING,
      }).andWhere('agreement.dueDate < CURRENT_DATE()');
    }
    if (query.dueDateFrom) {
      qb.andWhere('agreement.dueDate >= :dueDateFrom', { dueDateFrom: query.dueDateFrom });
    }
    if (query.dueDateTo) {
      qb.andWhere('agreement.dueDate <= :dueDateTo', { dueDateTo: query.dueDateTo });
    }
    if (query.search) {
      qb.andWhere(
        '(agreement.description LIKE :q OR agreement.remarks LIKE :q OR request.ecieInternalCode LIKE :q)',
        { q: `%${query.search.trim()}%` },
      );
    }

    qb.orderBy('minute.year', 'DESC')
      .addOrderBy('minute.minuteNumber', 'ASC')
      .addOrderBy('agreement.resolutionNumber', 'ASC')
      .skip(query.skip)
      .take(query.limit);

    const [data, total] = await qb.getManyAndCount();
    return buildPaginatedResult(data, total, query.page, query.limit);
  }

  async updateStatus(id: string, dto: UpdateAgreementStatusDto): Promise<CommitteeResolution> {
    const agreement = await this.findOne(id);
    agreement.status = dto.status;

    if (dto.status === ResolutionStatus.FULFILLED) {
      agreement.completedDate = dto.completedDate ? new Date(dto.completedDate) : new Date();
    } else if (dto.status === ResolutionStatus.PENDING) {
      agreement.completedDate = null;
    }

    if (dto.remarks !== undefined) {
      agreement.remarks = dto.remarks;
    }

    await this.agreementRepo.save(agreement);
    return this.findOne(id);
  }

  async registerOfcDecision(
    id: string,
    dto: RegisterOfcDecisionDto,
  ): Promise<CommitteeResolution> {
    return this.dataSource.transaction(async (manager) => {
      const agreement = await this.findOne(id, manager);
      agreement.ofcDecisionStatus = dto.ofcDecisionStatus;
      agreement.ofcMinuteNumber = dto.ofcMinuteNumber ?? agreement.ofcMinuteNumber;
      agreement.ofcResolutionNumber =
        dto.ofcResolutionNumber ?? agreement.ofcResolutionNumber;
      agreement.ofcDecisionDate = dto.ofcDecisionDate
        ? new Date(dto.ofcDecisionDate)
        : agreement.ofcDecisionDate;

      if (dto.remarks !== undefined) {
        agreement.remarks = dto.remarks;
      }

      await manager.save(CommitteeResolution, agreement);

      // Si el acuerdo elevaba el contrato principal, propaga el resultado OFC al contrato
      if (
        agreement.resolutionType === ResolutionType.ELEVATE_TO_COMPANY &&
        agreement.relatedRequests.length > 0
      ) {
        for (const req of agreement.relatedRequests) {
          if (dto.ofcDecisionStatus === OfcDecisionStatus.APPROVED_OFC) {
            req.approvalStatus = RequestStatus.APPROVED_COMPANY;
          } else if (dto.ofcDecisionStatus === OfcDecisionStatus.REJECTED_OFC) {
            req.approvalStatus = RequestStatus.REJECTED_COMPANY;
          }
          await manager.save(ContractRequest, req);
        }
      }

      return this.findOne(id, manager);
    });
  }

  async getComplianceSummary(year: number) {
    const rows = await this.agreementRepo
      .createQueryBuilder('a')
      .select('a.status', 'status')
      .addSelect('COUNT(a.id)', 'count')
      .where('a.year = :year', { year })
      .groupBy('a.status')
      .getRawMany<{ status: ResolutionStatus; count: string }>();

    const overdueCount = await this.agreementRepo
      .createQueryBuilder('a')
      .where('a.year = :year', { year })
      .andWhere('a.status = :pending', { pending: ResolutionStatus.PENDING })
      .andWhere('a.dueDate < CURRENT_DATE()')
      .getCount();

    const pendingOfcCertificateCount = await this.agreementRepo
      .createQueryBuilder('a')
      .where('a.year = :year', { year })
      .andWhere('a.ofcDecisionStatus = :pendingOfc', {
        pendingOfc: OfcDecisionStatus.PENDING_OFC,
      })
      .getCount();

    const byStatus = Object.fromEntries(
      Object.values(ResolutionStatus).map((s) => [s, 0]),
    ) as Record<ResolutionStatus, number>;

    let total = 0;
    for (const r of rows) {
      const n = Number(r.count);
      byStatus[r.status] = n;
      total += n;
    }

    return {
      year,
      total,
      byStatus,
      overdueCount,
      pendingOfcCertificateCount,
      complianceRatePercent:
        total - byStatus.DRAFT > 0
          ? Number(((byStatus.FULFILLED / (total - byStatus.DRAFT)) * 100).toFixed(2))
          : 0,
    };
  }

  async findOne(id: string, manager = this.dataSource.manager): Promise<CommitteeResolution> {
    const agreement = await manager.findOne(CommitteeResolution, {
      where: { id },
      relations: ['minute', 'responsibleWorker', 'relatedRequests'],
    });
    if (!agreement) {
      throw new NotFoundException(`Acuerdo ${id} no encontrado.`);
    }
    return agreement;
  }

  async update(id: string, dto: UpdateAgreementDto): Promise<CommitteeResolution> {
    const existing = await this.findOne(id);
    Object.assign(existing, {
      ...dto,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : existing.dueDate,
    });
    await this.agreementRepo.save(existing);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const existing = await this.findOne(id);
    await this.agreementRepo.softRemove(existing);
  }

  private toIsoDate(date: Date | string): string {
    return typeof date === 'string' ? date.slice(0, 10) : date.toISOString().slice(0, 10);
  }
}
```

---

## 6. Diseño de API RESTful y Matriz de Permisos (RBAC)

Se exponen **dos vías complementarias de acceso REST**:
1. **Rutas jerárquicas desde `Reuniones` (`/meetings/:meetingId/agreements`)** — ideales para la vista de un Acta específica del CC donde se listan y agregan todos los acuerdos tomados en esa reunión.
2. **Rutas directas del recurso `Acuerdos` (`/agreements`)** — ideales para el Libro Anual de Acuerdos (réplica directa de la pestaña `'Acuerdos'`), filtros transversales, alertas de vencimiento y seguimiento de certificos OFC.

| Método | Endpoint | Roles Permitidos | Descripción Funcional |
| :---: | :--- | :---: | :--- |
| `POST` | `/meetings` | `ADMIN`, `GESTOR` | Crea una Reunión (`Acta No.`, `Fecha`, `Asistentes`) y autogenera su Acuerdo inicial de Orden del Día. |
| `GET` | `/meetings` | `ADMIN`, `GESTOR`, `LECTOR` | Lista reuniones paginadas por año con conteo de acuerdos (`total`, `cumplidos`, `pendientes`). |
| `GET` | `/meetings/:meetingId` | `ADMIN`, `GESTOR`, `LECTOR` | Obtiene el detalle de una Reunión incluyendo todos sus **acuerdos ordenados** y asistentes. |
| `GET` | `/meetings/:meetingId/agreements` | `ADMIN`, `GESTOR`, `LECTOR` | Lista todos los acuerdos pertenecientes a una reunión específica. |
| `POST` | `/meetings/:meetingId/agreements` | `ADMIN`, `GESTOR` | Crea un nuevo acuerdo directamente asociado a la reunión `:meetingId`. |
| `POST` | `/meetings/:meetingId/agreements/bulk` | `ADMIN`, `GESTOR` | Registra un lote completo de acuerdos de una sesión en una sola transacción ACID. |
| `GET` | `/agreements` | `ADMIN`, `GESTOR`, `LECTOR` | Consulta paginada y filtrable del Libro de Acuerdos (por año, acta, estado, tipo, OFC, vencidos, texto/código ECIE). |
| `GET` | `/agreements/summary?year=2026` | `ADMIN`, `GESTOR`, `LECTOR` | KPIs ejecutivos: total anual, % cumplimiento, vencidos y pendientes de certifico OFC. |
| `GET` | `/agreements/:id` | `ADMIN`, `GESTOR`, `LECTOR` | Obtiene un acuerdo con su reunión origen, responsable y contratos vinculados. |
| `PATCH` | `/agreements/:id` | `ADMIN`, `GESTOR` | Actualiza redacción, punto, fecha compromiso, responsable o contratos vinculados. |
| `PATCH` | `/agreements/:id/status` | `ADMIN`, `GESTOR` | Marca el acuerdo como `FULFILLED`, `UNFULFILLED` o `PENDING` (registra `completedDate`). |
| `PATCH` | `/agreements/:id/ofc-decision` | `ADMIN`, `GESTOR` | Registra la respuesta de la Empresa/OFC (`Acta OFC`, `Acuerdo OFC`, `Fecha`) y actualiza el contrato. |
| `DELETE` | `/agreements/:id` | `ADMIN` | Eliminación lógica (`Soft Delete` vía `deleted_at`) para preservar auditoría institucional. |

### Ejemplo de Payload: Creación de Reunión con Múltiples Acuerdos (`POST /meetings/:meetingId/agreements/bulk`)

```json
{
  "agreements": [
    {
      "agendaItem": "-",
      "resolutionType": "ELEVATE_CONCURRENCE",
      "description": "Elevar a la empresa la concurrencia del contrato ECIE 2026-20-07 de prestación de servicios con el TCP Rubisel Almarales Hernández.",
      "responsible": "Miembros del CC",
      "dueDate": "2026-02-04",
      "status": "FULFILLED"
    },
    {
      "agendaItem": "-",
      "resolutionType": "ELEVATE_TO_COMPANY",
      "description": "Elevar a la empresa el contrato ECIE 2026-20-07 de prestación de servicios con el TCP Rubisel Almarales Hernández.",
      "responsible": "Miembros del CC",
      "dueDate": "2026-02-04",
      "status": "FULFILLED",
      "remarks": "falta certifico firmado OFC",
      "contractRequestIds": ["8f14e45f-ceea-467a-a832-712345678901"]
    }
  ]
}
```

---

## 7. Algoritmo ETL / Seeder para Importar la Pestaña `'Acuerdos'` Completa

Dado que en el Excel las columnas `Fecha` y `Acta No.` solo están rellenas en la primera fila de cada sesión (efecto *group-header*), el importador hacia `Meetings` + `Agreements` debe aplicar un algoritmo **Forward-Fill con Detección Automática de Contratos y Clasificación**:

```typescript
/**
 * Reglas de transformación fila a fila para importar la hoja 'Acuerdos' (filas 8..210):
 */
// 1. Forward-Fill de Reunión:
//    Si la fila trae (Col A: Fecha) y (Col B: Acta No.), crear o recuperar CommitteeMinute(year, minuteNumber).
//    Mantener `currentMinute` en memoria para todas las filas subsiguientes donde Col A y Col B estén vacías.

// 2. Clasificación automática (ResolutionType) a partir de Col E (Detalle):
//    - /orden del d[ií]a/i                         -> ResolutionType.AGENDA_APPROVAL
//    - /cancelaci[oó]n del contrato/i              -> ResolutionType.CANCEL_CONTRACT
//    - /^ele[vb]ar.*concur+encia/i                 -> ResolutionType.ELEVATE_CONCURRENCE
//    - /^ele[vb]ar\b/i                             -> ResolutionType.ELEVATE_TO_COMPANY
//    - /^a[bp]robar\b/i                            -> ResolutionType.APPROVE_CONTRACT
//    - Resto                                       -> ResolutionType.GENERAL

// 3. Extracción automática de código(s) contractual(es) ECIE en Col E:
//    Regex: /\b(?:ECIE\s+)?(20\d{2}-\d{2}-\d{1,3}(?:-\d{1,2})*)\b/gi
//    Normaliza "2026-20-26" -> "ECIE 2026-20-26" y "ECIE ECIE 2026-20-10-1" -> "ECIE 2026-20-10-1",
//    buscando coincidencia exacta en `contract_requests.ecie_internal_code` para poblar la tabla puente N:M.

// 4. Normalización de Estado (Cols H, I, J):
//    - Col H === 1 -> ResolutionStatus.FULFILLED
//    - Col I === 1 -> ResolutionStatus.UNFULFILLED
//    - Col J === 1 -> ResolutionStatus.PENDING
//    - Todas vacías y Col D vacía (Actas 41..50, fila 182) -> ResolutionStatus.DRAFT

// 5. Parseo de Comentarios de Celda OFC (Ej: "Aprobado por OFC\n01/04/2026\nAct:12 Acd:117"):
//    Regex: /(NO\s+)?Aprobado por OFC[:\s]*(\d{2}\/\d{2}\/\d{4}).*?(?:Act(?:a)?[:\s]*(\d+)).*?(?:Ac(?:d|u)[:\s]*(\d+))/is
```

---

## 8. Plan de Implementación Paso a Paso en `contratacion-back`

1. **Fase 1 — Evolución de Entidades (`committee_minutes` y `committee_resolutions`):**
   - Incorporar `MeetingStatus`, `ResolutionType`, `OfcDecisionStatus` y el estado `DRAFT` en `ResolutionStatus`.
   - Agregar `year`, `resolutionType`, `responsibleWorkerId`, `ofcDecisionStatus`, `ofcMinuteNumber`, `ofcResolutionNumber`, `ofcDecisionDate` en `CommitteeResolution` y relación `attendees` (`meeting_workers`) en `CommitteeMinute` usando `type Relation<T>`.
2. **Fase 2 — Módulo de Reuniones (`src/modules/meetings/`):**
   - Implementar `MeetingsModule`, `MeetingsService` y `MeetingsController` con CRUD completo, asignación de miembros del CC (`Workers`) y creación automática del acuerdo de Orden del Día.
3. **Fase 3 — Módulo de Acuerdos (`src/modules/agreements/`):**
   - Implementar `AgreementsModule`, `AgreementsService` y `AgreementsController`, más los sub-endpoints anidados `/meetings/:meetingId/agreements`.
   - Registrar `MeetingsModule` y `AgreementsModule` en `src/app.module.ts`.
4. **Fase 4 — Ampliación de Seeds y Pruebas Automatizadas (Vitest):**
   - Actualizar `contracts-and-minutes.seed.data.ts` y `database-seeder.service.ts` con los nuevos campos tipados.
   - Crear `agreements.service.spec.ts` y `meetings.service.spec.ts` cubriendo:
     - Relación `1:N` (creación de varios acuerdos en una misma reunión y borrado en cascada/soft-delete).
     - Autogeneración de `resolutionNumber` anual y soporte de `DRAFT` sin número.
     - Rechazo de `dueDate < sessionDate`.
     - Propagación de dictamen OFC hacia `ContractRequest`.
   - Verificar con `pnpm run build`, `pnpm run lint` (`oxlint --type-aware`) y `pnpm run test` y registrar los cambios en `MEMORY.md`.
