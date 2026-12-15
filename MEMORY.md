# MEMORY.md - Historial de Cambios y Progreso

## [2026-12-15] - Enriquecimiento de `ContractRequestService.findAll` con `id` y `name` de Empresa (`companies`)

### Cambios realizados:
1. **`src/modules/contracting/contracting.module.ts`:** registrado `Company` en `TypeOrmModule.forFeature([...])`.
2. **`src/modules/contracting/services/contract-request.service.ts` y `src/modules/contracting/contracting.controller.ts`:**
   - Inyectado `@InjectRepository(Company)` y definidos los tipos `ContractRequestCompanySummary` (`{ id: number; name: string }`) y `ContractRequestListItem`.
   - `findAll` adjunta `company: { id, name } | null` a cada contrato devuelto, resolviendo la empresa contra `companies` por `taxId`, nombre normalizado (`UEB` ↔ `Unidad Empresarial de Base`) o siglas.
3. **Pruebas y validación:**
   - Actualizado `src/modules/contracting/services/contract-request.service.spec.ts` (5 tests pasando, 16/16 en total).
   - Verificado con `pnpm run build`, `pnpm run lint` (`0 warnings, 0 errors`) y `pnpm run test`.

---

## [2026-12-14] - Carga Deduplicada de Empresas (`Registro del CC`) y Acuerdos (`Acuerdos`) 2025–2026

### Cambios realizados:
1. **Datasets de Acuerdos (`src/database/cc-sync/`):**
   - `agreements-2025.ts` (Actas 1–48, Acuerdos 1–276) y `agreements-2026.ts` (Actas 1–50, Acuerdos 1–180), incluyendo colores de dictamen OFC y comentarios de Acta/Acuerdo OFC.
2. **Script idempotente de sincronización (`src/database/sync-companies-and-agreements.ts` y `package.json`):**
   - Nuevo comando `pnpm run sync:companies-agreements` que opera en transacción ACID, descarta filas con información incompleta y evita duplicados por nombre normalizado (`UEB` ↔ `Unidad Empresarial de Base`), `taxId` y `(minuteId, resolutionNumber)`.
3. **Resultados verificados en MySQL (`contratacion_db`):**
   - **Empresas (`companies`):** `137` nuevas empresas insertadas desde `Registro del CC` 2025–2026 (`142` totales contando las `5` previas); omitidos duplicados (`Ramón de Antilla`, `SEPSA Holguín`) y filas incompletas (`2025` filas 207–208).
   - **Reuniones (`committee_minutes`):** `90` actas totales (`48` de 2025 + `42` de 2026); omitidas las Actas 43–50 de 2026 sin acuerdos completos.
   - **Acuerdos (`committee_resolutions`):** `381` nuevos acuerdos insertados (`235` de 2025 + `146` de 2026, total `389` en BD); omitidos `9` duplicados (`8` existentes de 2026 + `1` `Acuerdo No. 75` duplicado en Acta 12 de 2025) y `77` filas incompletas (`41` de 2025 + `36` de 2026 sin `Fecha Cmpto`, `Responsable`, `Acuerdo No.` o estado).
   - **Vínculos con contratos (`contract_request_resolutions`):** `362` nuevos vínculos creados (`367` totales).
   - Validación limpia con `pnpm run lint` (`0 warnings, 0 errors`).

---

## [2026-12-14] - Refactorización de `GET /contracting/requests` (`findAll`) con Filtrado Completo y Paginado de 10 por Defecto

### Cambios realizados:
1. **`src/modules/contracting/dto/find-contract-requests-query.dto.ts`:**
   - Límite por defecto cambiado a `10` (`DEFAULT_CONTRACT_REQUESTS_LIMIT = 10`), manteniendo `page = 1` y `MAX_LIMIT = 100`.
   - Agregados filtros completos y decoradores Swagger (`@ApiPropertyOptional`): `parentContractId`, `uebMinuteId`, `economyArchiveStatus`, `consecutiveNumber`, `currency`, rangos de fechas (`uebEntryDateFrom/To`, `signatureDateFrom/To`, `expirationDateFrom/To`), rango de montos (`minAmount`, `maxAmount`), `expiredOnly`, y ordenamiento (`sortBy` con enum `ContractRequestSortBy`, `sortOrder` `ASC`/`DESC`).
2. **`src/modules/contracting/services/contract-request.service.ts` y `src/modules/contracting/contracting.controller.ts`:**
   - `search` ampliado para buscar también en `counterparty.officialName`, `counterparty.acronym`, `uebMinutesReference` y `remarks`.
   - Ordenamiento por defecto determinístico (`registrationYear DESC`, `consecutiveNumber DESC`) y tipado explícito `Promise<PaginatedResult<ContractRequest>>` con `@ApiTags` y `@ApiOperation`.
3. **Pruebas y calidad:**
   - Agregadas pruebas unitarias en `src/modules/contracting/services/contract-request.service.spec.ts` (4 tests).
   - Verificado con `pnpm run build`, `pnpm run lint` (`0 warnings, 0 errors`) y `pnpm run test` (`15/15` pasando).

---

## [2026-12-14] - Sincronización Completa del "Registro del CC" (2025 y 2026 Actualizado)

### Cambios realizados:
1. **Datasets normalizados del Registro del CC (`src/database/cc-sync/`):**
   - `data-2025.ts`: 205 contratos del Excel 2025 (filas 8–212), mapas de colores (`APPROVED_COMPANY`, `PENDING_COMPANY`, `REJECTED_COMPANY`, `CANCELLED`, archivo gris en Economía), decodificación de fecha serial (`46231` → `2026-07-28` en `ECIE 2024-20-68-1`) y comentarios OFC.
   - `data-2026.ts`: 111 contratos del Excel 2026 actualizado (filas 8–118), incorporando los 6 nuevos registros (`No. 106`–`No. 111`: `ECIE 2026-20-43-1`, `ECIE 2026-20-53`, `ECIE 2026-20-54`, `ECIE 2026-20-55`, `ECIE 2026-20-27-2`, `ECIE 2026-20-56`) y actualizaciones de estados, fechas de firma/vencimiento, comentarios OFC y objetos/valores completados (`No. 101`–`104`).
2. **Script de sincronización transaccional (`src/database/sync-cc-registry.ts` y `package.json`):**
   - Nuevo comando `pnpm run sync:cc` (`nest build && node dist/database/sync-cc-registry.js`) que realiza upsert ACID por `ecie_internal_code`, preservando UUIDs y relaciones existentes, crea automáticamente áreas faltantes (`CLIENTE_3`, `CLIENTE_4`, `CLIENTE_6`, `CLIENTE_7`, `CLIENTE_10`, `CLIENTE_12`) y contrapartes canónicas, y resuelve jerarquías `parent_contract_id` intra-año e inter-año (2025 ↔ 2026).
3. **Ejecución y verificación en MySQL (`contratacion_db`):**
   - **2025:** `205` contratos insertados (`140 APPROVED_OK`, `53 APPROVED_COMPANY`, `5 PENDING_COMPANY`, `4 CANCELLED`, `2 MISSING_DATA`, `1 REJECTED_COMPANY`), `80` nuevas contrapartes.
   - **2026:** `6` contratos nuevos insertados, `105` existentes actualizados (`61 APPROVED_OK`, `43 APPROVED_COMPANY`, `4 REJECTED_COMPANY`, `3 CANCELLED`, más `1` registro de prueba `ECIE-TEST-FE-999`), `3` nuevas contrapartes.
   - **Totales en BD:** `317` contratos (`205` de 2025 + `112` de 2026), `140` contrapartes, `17` áreas especializadas y `67` relaciones padre-hijo (`59` nuevas vinculadas, de las cuales `29` enlazan suplementos/específicos de 2026 con contratos marco de 2025).
   - Validación limpia con `pnpm run lint` (`0 warnings, 0 errors` en 91 archivos).

---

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