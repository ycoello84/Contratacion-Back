# MEMORY.md - Historial de Cambios y Progreso

## [2026-12-13] - Verificación e Inserción de Contratos Faltantes de la Pestaña "Registro del CC"

### Cambios realizados:
1. **Auditoría contra base de datos (`contratacion_db`):**
   - Se verificaron los registros existentes en `contract_requests`: solo estaban cargados los primeros **20 contratos** (`No. 1` al `No. 20`, de `ECIE 2026-20-01` a `ECIE 2026-20-15-01`), faltando **85 contratos** (`No. 21` al `No. 105`, filas 28 a 112 del Excel, incluyendo la fila 71 sin numerar `ECIE 2026-20-34` como `No. 64`).
2. **Ampliación de catálogo de contrapartes (`src/modules/contracting/seeds/catalogs.seed.data.ts`):**
   - Incorporadas **40 nuevas contrapartes** normalizadas (pasando de 17 a **57 contrapartes** en `counterparties`), incluyendo naturaleza jurídica (`STATE_ENTERPRISE`, `UEB`, `COOPERATIVE`, `SME_LLC`, `SELF_EMPLOYED`, `OTHER`) y código fiscal cuando figura en el Excel.
3. **Nuevos contratos (`src/modules/contracting/seeds/remaining-contracts.seed.data.ts`):**
   - Registrados los **85 contratos faltantes** (`No. 21` al `No. 105`) integrados en `CONTRACT_REQUESTS_SEED` (`contracts-and-minutes.seed.data.ts`), mapeando importes, tipos de vigencia, conversión de fecha serial Excel (`47322` → `2029-07-23` en `ECIE 2026-20-17`), estados según colores de la hoja `Leyenda`, archivo en Economía y comentarios de dictamen OFC.
   - Resueltas automáticamente las jerarquías `parent_contract_id` entre contratos principales, específicos y suplementos (`ECIE 2026-20-19-01`, `ECIE 2026-20-27-1`, `ECIE 2025-20-75-02-1`, `ECIE 2026-20-35-01`, `ECIE 2026-20-10-1`, `ECIE 2026-20-28-1`, `ECIE 2026-20-50-01`).
4. **Script CLI idempotente (`src/database/seed-contracts.ts` y `package.json`):**
   - Nuevo comando `pnpm run seed:contracts` y validaciones explícitas en `DatabaseSeederService`.
   - Ejecutado exitosamente en MySQL (`20 ya existentes, 85 nuevos insertados` → **105/105 contratos** del Excel en BD) y validado con `pnpm run lint` (`0 errores, 0 warnings`).

---

## [2026-12-11] - Implementación de Módulos de Reuniones (`/meetings`) y Acuerdos (`/agreements`) del Comité de Contratación

### Cambios realizados:
1. **Especificación arquitectónica:**
   - Creación de `docs/architecture/modulo_acuerdos_y_reuniones_cc.md` basada en la pestaña `'Acuerdos'` del Excel 2026 y su relación `1:N` con Reuniones (`Actas del CC`).
2. **Evolución de entidades y enums (`src/modules/agreements/enums/agreement.enums.ts` y `src/modules/contracting/entities/`):**
   - Nuevos enums: `MeetingStatus`, `ResolutionType`, `OfcDecisionStatus` y estado `DRAFT` en `ResolutionStatus` (re-exportados en `contracting.enums.ts` para compatibilidad).
   - `CommitteeMinute` (`committee_minutes`): agregados `status` y relación `M:N` `attendees` (`meeting_workers`) con `Worker`.
   - `CommitteeResolution` (`committee_resolutions`): agregados `year`, `resolutionType`, `responsibleWorker` / `responsibleWorkerId`, trazabilidad OFC (`ofcDecisionStatus`, `ofcMinuteNumber`, `ofcResolutionNumber`, `ofcDecisionDate`) y `resolutionNumber` nullable para acuerdos `DRAFT`. Se definió `@Index('IDX_committee_resolutions_minute_id')` sobre `minuteId` e índice único `@Index(['resolutionNumber', 'minuteId'], { unique: true })` para evitar bloqueo `ER_DROP_INDEX_FK` en MySQL 8 al sincronizar columnas con TypeORM.
   - Actualizado `DatabaseSeederService` para persistir `year` en las resoluciones sembradas.
3. **Módulo de Reuniones (`src/modules/meetings/`):**
   - `MeetingsModule`, `MeetingsController`, `MeetingsService` y DTOs (`CreateMeetingDto`, `UpdateMeetingDto`, `FindMeetingsQueryDto`).
   - Autogeneración de `minuteNumber` por año, asignación de trabajadores asistentes y creación automática del acuerdo inicial de aprobación del Orden del Día.
4. **Módulo de Acuerdos (`src/modules/agreements/`):**
   - `AgreementsModule`, `AgreementsController` (`/agreements`), `MeetingAgreementsController` (`/meetings/:meetingId/agreements`), `AgreementsService` y DTOs (`CreateAgreementDto`, `CreateMeetingAgreementDto`, `BulkCreateAgreementsDto`, `UpdateAgreementDto`, `UpdateAgreementStatusDto`, `RegisterOfcDecisionDto`, `FindAgreementsQueryDto`).
   - Autogeneración atómica del consecutivo anual `resolutionNumber`, validación cronológica (`dueDate >= sessionDate`), carga masiva transaccional por reunión (`/bulk`), KPIs de cumplimiento (`/agreements/summary`) y propagación de dictamen OFC/cancelación hacia `ContractRequest`.
   - Registrados `MeetingsModule` y `AgreementsModule` en `src/app.module.ts`.
5. **Calidad y pruebas:**
   - Nuevas pruebas unitarias en `src/modules/meetings/meetings.service.spec.ts` (4 tests) y `src/modules/agreements/agreements.service.spec.ts` (5 tests).
   - Verificación limpia con `pnpm run build`, `pnpm run lint` (`0 errores, 0 warnings`) y `pnpm run test` (`11/11 pasando`).

---

## [2026-11-08] - Seed de administrador del sitio

### Cambios realizados:
1. **Seed automático en arranque (`src/modules/users/users-seed.service.ts`):**
   - Reemplazada la condición "solo si no hay usuarios" por verificación idempotente del email configurado (`findByEmailWithPassword`).
   - Crea el usuario `ADMIN` si no existe; si ya existe, solo registra log y no falla el arranque.
2. **Script manual de seed (`src/database/seed-admin.ts`):**
   - Nuevo script TypeORM standalone para insertar el administrador directamente en la base de datos sin levantar la app.
   - Usa configuración/env (`configuration()`), hashea contraseña con `bcrypt` y es idempotente por email.
3. **Configuración por defecto actualizada:**
   - `src/config/configuration.ts`, `src/config/env.validation.ts`, `.env` y `.env.example` ahora usan por defecto:
     - `SEED_ADMIN_EMAIL=contrahlg@gmail.com`
     - `SEED_ADMIN_PASSWORD=Admin123*`
     - `SEED_ADMIN_NOMBRE=Administrador del sitio`
4. **NPM script:**
   - Agregado `seed:admin` en `package.json` (`node --import tsx src/database/seed-admin.ts`). Requiere `tsx`/entorno compatible con TS ESM; alternativa equivalente si no está instalado: ejecutar tras `build` con `node dist/database/seed-admin.js` (ajustando la salida) o usar el seed automático al iniciar la app.

---



### Cambios realizados:
1. **Módulo de Empresas (`/companies`):**
   - Incorporación de los atributos `siglas`, `es_ueb` y la relación autorreferenciada `parent_empresa_id` (`parentEmpresa` / `uebs`).
   - Actualización de `CreateCompanyDto`, `UpdateCompanyDto` y `FindCompaniesQueryDto` con soporte para filtrado por UEBs y empresa matriz.
   - Validaciones en `CompaniesService` para verificar la existencia de la empresa matriz y evitar autorreferencias circulares.

2. **Módulo de Trabajadores (`/workers`):**
   - Agregados los campos `es_miembro_cc` (booleano) y `cargo_cc` (rol en el Comité de Contratación: Presidente, Secretario, Vocal, etc.).
   - Actualización de los DTOs de creación, edición y búsqueda con filtro `esMiembroCc`.

3. **Módulo de Reuniones de Comité de Contratación (`/meetings`):**
   - Refactorizado al modelo de Sesiones/Actas del CC con `numero_acta`, `fecha_reunion` y `orden_del_dia`.
   - Soporte para relaciones:
     - Participantes / Asistentes (M:N con `Workers` mediante `meeting_workers`).
     - Contratos evaluados (1:N con `Contracts`).
     - Acuerdos adoptados (1:N con `Agreements`).

4. **Módulo de Contratos y Suplementos (`/contracts`):**
   - Migración completa de la estructura obsoleta V1 a la especificación enriquecida V2:
     - `no_contrato`: Código o número asignado (único).
     - `tipo_relacion_contractual`: Enum (`CONTRATO_PRINCIPAL`, `CONTRATO_ESPECIFICO`, `SUPLEMENTO`).
     - `contrato_padre_id`: Relación autoreferenciada N:1 hacia el contrato principal con validación obligatoria para suplementos y específicos.
     - `objeto`: Texto descriptivo del contrato.
     - `area_especializada`: Departamento o área solicitante.
     - `valor`: Decimal monetario con soporte para montos específicos.
     - `sin_valor_refiere`: Booleano para contratos marco o sin valor determinado en la firma.
     - `fecha_entrada_ueb` y `fecha_emision_dictamen`.
     - `estado_aprobacion_cc`: Enum con los 8 estados exactos del Comité (`APROBADO_Y_OK`, `APROBADO_EMPRESA`, `PENDIENTE_APROBACION_EMPRESA`, `NO_APROBADO_CC_EMPRESA`, `NO_APROBADO_CC_UEB`, `CANCELADO`, `FALTAN_DATOS`, `ARCHIVADO_ECONOMIA`).
     - `acta_cc_id`: Asociación N:1 con el acta del CC correspondiente.
   - Eliminación de archivos obsoletos de estados (`contract-status.enum.ts` y `contract-status.transitions.ts`).

5. **Nuevo Módulo de Acuerdos del Comité (`/agreements`):**
   - Creación completa del módulo con `AgreementsModule`, `AgreementsController`, `AgreementsService` y la entidad `Agreement`.
   - Atributos: `numero_acuerdo`, `acta_cc_id`, `contrato_id`, `punto`, `detalle`, `responsable_id`, `fecha_cumplimiento`, `estado_cumplimiento` (`CUMPLIDO`, `NO_CUMPLIDO`, `PENDIENTE`).
   - Registro en `AppModule` con control de acceso por roles (RBAC).

6. **Pruebas, Configuración y Calidad de Código:**
   - Corrección de pruebas unitarias en `AppController` (`getInfo()` y `getHealth()`) y pruebas de integración e2e.
   - Adición de pruebas unitarias para `AgreementsService`.
   - Eliminación de la directiva obsoleta `version: '3.8'` en `docker-compose.yml`.
   - Creación de `.env.example` con la plantilla de configuración recomendada.
   - Verificación de compilación limpia (`pnpm run build`) y validación estricta con linter (`oxlint --type-aware`: 0 errores, 0 warnings en 72 archivos).
   - **Corrección de dependencias circulares en ESM:** Aplicación de `Relation<T>` de TypeORM en todas las relaciones de entidades (`Agreement`, `Meeting`, `Contract`, `Company`, `Worker`) para evitar `ReferenceError: Cannot access 'X' before initialization` causado por `emitDecoratorMetadata` en módulos ES (`"type": "module"`).
   - **Resolución de conflicto de migración TypeORM en MySQL 8:** Limpieza de filas de prueba de la versión anterior en `meetings` y `contracts` para permitir la sincronización de columnas `NOT NULL` sin colisionar con el modo estricto `NO_ZERO_DATE` de MySQL.
   - Integración de documentación Swagger en `/docs` vía `@nestjs/swagger`.

---

## [2026-11-12] - Renombrado de propiedad `value` a `contractValue` en DTOs de contratos

### Cambios realizados:
1. **`src/modules/contracts/dto/create-contract.dto.ts`:** propiedad `value` renombrada a `contractValue` (opcional, `IsNumberString`).
2. **`src/modules/contracts/dto/update-contract.dto.ts`:** propiedad `value` renombrada a `contractValue` (opcional, `| null`).
3. **`src/modules/contracts/contracts.service.ts`:** se traduce `createContractDto.contractValue` → `value` de la entidad al crear, y `updateContractDto.contractValue` → `contract.value` al actualizar. La entidad conserva `value` (ver recomendación abajo).
4. **Pruebas unitarias nuevas:**
   - `src/modules/contracts/contracts.service.spec.ts`: 9 pruebas (create con/ sin/ contractValue undefined, duplicado de número, empresa inexistente; update con contractValue, sin modificar, null, contrato no existente).
   - `src/modules/contracts/contracts.controller.spec.ts`: 3 pruebas (delegación create y update con contractValue).
   - Resultado: 12/12 pruebas pasando; `tsc --noEmit` sin errores.

### Recomendación sobre la entidad (`src/modules/contracts/entities/contract.entity.ts`):
- **No se cambió la propiedad `value` en la entidad por ahora.** La entidad conserva `value` (mapeada a columna de BD) y el service hace el mapeo DTO `contractValue` → entidad `value`.
- **Razón:** evitar una migración de BD (renombrar columna) que requiere coordinación y podría afectar datos existentes. La separación API (`contractValue`, más descriptivo para clientes) vs entidad/BD (`value`) es válida y común.
- **Si se desea consistencia total** (DTO = entidad = columna BD), se recomienda:
  1. Renombrar en `contract.entity.ts`: `value` → `contractValue` (con `@Column({ name: 'valor' })` o `contract_value` según se quiera llamar la columna).
  2. Cambiar `contracts.service.ts`: `contract.value` → `contract.contractValue`.
  3. Ejecutar migración SQL: `ALTER TABLE contracts RENAME COLUMN valor TO contract_value;` (ajustar al nombre real de columna actual).
  4. Revisar QueryBuilders y cualquier SQL que reference `contract.value` / `valor`.

---

## [2026-10-19] - Configuración Inicial
- **Cambios realizados:**
  - Creación del fichero `docker-compose.yml` para levantar la base de datos MySQL 8.0.
  - Resolución de conflicto en el puerto `3306` de la máquina host (mapeo a `3307:3306`).
- **Notas técnicas:**
  - Configuración inicial de TypeORM y entorno modular NestJS.