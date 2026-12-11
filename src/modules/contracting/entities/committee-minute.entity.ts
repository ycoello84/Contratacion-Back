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
import { MeetingStatus } from '../../agreements/enums/agreement.enums.js';
import { Worker } from '../../workers/entities/worker.entity.js';
import { CommitteeResolution } from './committee-resolution.entity.js';

/**
 * Representa cada sesión ordinaria o extraordinaria del Comité de Contratación (Acta / Reunión).
 * Agrupa los acuerdos tomados en una misma fecha (Hoja "Acuerdos", relación 1:N).
 */
@Entity('committee_minutes')
@Index(['year', 'minuteNumber'], { unique: true })
export class CommitteeMinute extends BaseEntity {
  /** Año de celebración del acta */
  @Column({ type: 'smallint', unsigned: true })
  year: number;

  /** Número consecutivo anual del acta (Ej: 1, 2, 3...) */
  @Column({ name: 'minute_number', type: 'int', unsigned: true })
  minuteNumber: number;

  /** Fecha oficial de la sesión del Comité */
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

  /** Notas generales o resumen del orden del día */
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

  /** Acuerdos aprobados en esta sesión (1 Reunión : N Acuerdos) */
  @OneToMany(() => CommitteeResolution, (resolution) => resolution.minute, {
    cascade: ['insert', 'update'],
  })
  resolutions: Relation<CommitteeResolution>[];
}
