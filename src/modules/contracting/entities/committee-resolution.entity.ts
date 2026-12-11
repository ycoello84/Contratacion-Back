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
import {
  OfcDecisionStatus,
  ResolutionStatus,
  ResolutionType,
} from '../../agreements/enums/agreement.enums.js';
import { Worker } from '../../workers/entities/worker.entity.js';
import { CommitteeMinute } from './committee-minute.entity.js';
import { ContractRequest } from './contract-request.entity.js';

/**
 * Modela cada acuerdo individual adoptado dentro de una Reunión / Acta del Comité de Contratación.
 * Permite controlar responsables, fechas límite, cumplimiento efectivo, dictamen OFC y vinculación
 * con una o varias solicitudes de contrato.
 */
@Entity('committee_resolutions')
@Index(['resolutionNumber', 'minuteId'], { unique: true })
@Index(['year', 'resolutionNumber'])
export class CommitteeResolution extends BaseEntity {
  /** Reunión / Acta a la que pertenece el acuerdo (Relación N:1 obligatoria) */
  @ManyToOne(() => CommitteeMinute, (minute) => minute.resolutions, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'minute_id' })
  minute: Relation<CommitteeMinute>;

  @Index('IDX_committee_resolutions_minute_id')
  @Column({ name: 'minute_id', type: 'uuid' })
  minuteId: string;

  /** Año fiscal heredado de la reunión para consultas y numeración anual */
  @Index()
  @Column({ type: 'smallint', unsigned: true, default: 2026 })
  year: number;

  /** Punto del orden del día bajo el cual se discutió (Columna "Punto") */
  @Column({
    name: 'agenda_item',
    type: 'varchar',
    length: 30,
    nullable: true,
    default: '-',
  })
  agendaItem: string | null;

  /**
   * Número consecutivo anual del acuerdo (Columna "Acuerdo No.").
   * Nullable únicamente cuando el acuerdo está en estado DRAFT (reuniones pre-agendadas).
   */
  @Column({
    name: 'resolution_number',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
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

  /** Redacción íntegra del acuerdo aprobado (Columna "Detalle") */
  @Column({ type: 'text' })
  description: string;

  /** Responsable designado para ejecutar el acuerdo (Por defecto: "Miembros del CC") */
  @Column({ type: 'varchar', length: 150, default: 'Miembros del CC' })
  responsible: string;

  /** Trabajador específico designado como responsable directo (opcional) */
  @ManyToOne(() => Worker, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'responsible_worker_id' })
  responsibleWorker: Relation<Worker> | null;

  @Column({ name: 'responsible_worker_id', type: 'int', nullable: true })
  responsibleWorkerId: number | null;

  /** Fecha compromiso pactada para su cumplimiento (Columna "Fecha Cmpto") */
  @Index()
  @Column({ name: 'due_date', type: 'date', nullable: true })
  dueDate: Date | null;

  /** Fecha real en que se verificó el cumplimiento */
  @Column({ name: 'completed_date', type: 'date', nullable: true })
  completedDate: Date | null;

  /** Estado actual de cumplimiento del acuerdo */
  @Index()
  @Column({
    type: 'enum',
    enum: ResolutionStatus,
    default: ResolutionStatus.PENDING,
  })
  status: ResolutionStatus;

  /** Estado del dictamen de la Oficina Central (OFC / CC Empresa) */
  @Index()
  @Column({
    name: 'ofc_decision_status',
    type: 'enum',
    enum: OfcDecisionStatus,
    default: OfcDecisionStatus.NOT_APPLICABLE,
  })
  ofcDecisionStatus: OfcDecisionStatus;

  /** Número de Acta del CC de la Empresa / OFC donde se evaluó */
  @Column({
    name: 'ofc_minute_number',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  ofcMinuteNumber: number | null;

  /** Número de Acuerdo adoptado por la OFC */
  @Column({
    name: 'ofc_resolution_number',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  ofcResolutionNumber: number | null;

  /** Fecha de decisión en la OFC */
  @Column({ name: 'ofc_decision_date', type: 'date', nullable: true })
  ofcDecisionDate: Date | null;

  /** Observaciones de seguimiento (Ej: "Falta certificado firmado OFC", "Convenio EISA") */
  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  /** Expedientes contractuales asociados a este acuerdo */
  @ManyToMany(() => ContractRequest, (request) => request.resolutions)
  relatedRequests: Relation<ContractRequest>[];
}
