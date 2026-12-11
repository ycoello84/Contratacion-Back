import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, type EntityManager, In, Repository } from 'typeorm';
import {
  buildPaginatedResult,
  type PaginatedResult,
} from '../../common/dto/pagination.dto.js';
import {
  MeetingStatus,
  OfcDecisionStatus,
  ResolutionStatus,
  ResolutionType,
} from '../agreements/enums/agreement.enums.js';
import { CommitteeMinute } from '../contracting/entities/committee-minute.entity.js';
import { CommitteeResolution } from '../contracting/entities/committee-resolution.entity.js';
import { Worker } from '../workers/entities/worker.entity.js';
import { CreateMeetingDto } from './dto/create-meeting.dto.js';
import { FindMeetingsQueryDto } from './dto/find-meetings-query.dto.js';
import { UpdateMeetingDto } from './dto/update-meeting.dto.js';

@Injectable()
export class MeetingsService {
  constructor(
    @InjectRepository(CommitteeMinute)
    private readonly meetingRepo: Repository<CommitteeMinute>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateMeetingDto): Promise<CommitteeMinute> {
    return this.dataSource.transaction(async (manager) => {
      let minuteNumber = dto.minuteNumber;

      if (minuteNumber === undefined) {
        const rawMax = await manager
          .createQueryBuilder(CommitteeMinute, 'm')
          .setLock('pessimistic_write')
          .select('MAX(m.minuteNumber)', 'max')
          .where('m.year = :year', { year: dto.year })
          .getRawOne<{ max: number | null }>();
        minuteNumber = (Number(rawMax?.max) || 0) + 1;
      } else {
        const existing = await manager.findOne(CommitteeMinute, {
          where: { year: dto.year, minuteNumber },
        });
        if (existing) {
          throw new ConflictException(
            `Ya existe el Acta No. ${minuteNumber} para el año ${dto.year}.`,
          );
        }
      }

      const attendees = await this.resolveAttendees(manager, dto.attendeeIds);
      const status = dto.status ?? MeetingStatus.IN_SESSION;

      const meeting = manager.create(CommitteeMinute, {
        year: dto.year,
        minuteNumber,
        sessionDate: new Date(dto.sessionDate),
        status,
        agendaSummary: dto.agendaSummary?.trim() || null,
        attendees,
      });

      const savedMeeting = await manager.save(CommitteeMinute, meeting);

      const shouldAutoCreateAgenda =
        (dto.autoCreateAgendaAgreement ?? true) &&
        status !== MeetingStatus.CANCELLED;

      if (shouldAutoCreateAgenda) {
        const isScheduled = status === MeetingStatus.SCHEDULED;
        let resolutionNumber: number | null = null;

        if (!isScheduled) {
          const rawMaxRes = await manager
            .createQueryBuilder(CommitteeResolution, 'r')
            .setLock('pessimistic_write')
            .select('MAX(r.resolutionNumber)', 'max')
            .where('r.year = :year', { year: savedMeeting.year })
            .getRawOne<{ max: number | null }>();
          resolutionNumber = (Number(rawMaxRes?.max) || 0) + 1;
        }

        const agendaResolution = manager.create(CommitteeResolution, {
          minuteId: savedMeeting.id,
          year: savedMeeting.year,
          agendaItem: '-',
          resolutionNumber,
          resolutionType: ResolutionType.AGENDA_APPROVAL,
          description:
            'Aprobar el Orden del Día para la reunión del Comité de Contratación.',
          responsible: 'Miembros del CC',
          dueDate: isScheduled ? null : new Date(dto.sessionDate),
          completedDate: isScheduled ? null : new Date(dto.sessionDate),
          status: isScheduled
            ? ResolutionStatus.DRAFT
            : ResolutionStatus.FULFILLED,
          ofcDecisionStatus: OfcDecisionStatus.NOT_APPLICABLE,
        });

        await manager.save(CommitteeResolution, agendaResolution);
      }

      return this.findOne(savedMeeting.id, manager);
    });
  }

  async findAll(
    query: FindMeetingsQueryDto,
  ): Promise<PaginatedResult<CommitteeMinute>> {
    const qb = this.meetingRepo
      .createQueryBuilder('meeting')
      .leftJoinAndSelect('meeting.attendees', 'attendee')
      .leftJoinAndSelect('meeting.resolutions', 'resolution');

    if (query.year !== undefined) {
      qb.andWhere('meeting.year = :year', { year: query.year });
    }
    if (query.minuteNumber !== undefined) {
      qb.andWhere('meeting.minuteNumber = :minuteNumber', {
        minuteNumber: query.minuteNumber,
      });
    }
    if (query.status) {
      qb.andWhere('meeting.status = :status', { status: query.status });
    }
    if (query.dateFrom) {
      qb.andWhere('meeting.sessionDate >= :dateFrom', {
        dateFrom: query.dateFrom,
      });
    }
    if (query.dateTo) {
      qb.andWhere('meeting.sessionDate <= :dateTo', { dateTo: query.dateTo });
    }
    if (query.search) {
      qb.andWhere('meeting.agendaSummary LIKE :search', {
        search: `%${query.search.trim()}%`,
      });
    }

    qb.orderBy('meeting.year', 'DESC')
      .addOrderBy('meeting.minuteNumber', 'DESC')
      .addOrderBy('resolution.resolutionNumber', 'ASC')
      .skip(query.skip)
      .take(query.limit);

    const [data, total] = await qb.getManyAndCount();
    return buildPaginatedResult(data, total, query.page, query.limit);
  }

  async findOne(
    id: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<CommitteeMinute> {
    const meeting = await manager
      .createQueryBuilder(CommitteeMinute, 'meeting')
      .leftJoinAndSelect('meeting.attendees', 'attendee')
      .leftJoinAndSelect('meeting.resolutions', 'resolution')
      .leftJoinAndSelect('resolution.responsibleWorker', 'responsibleWorker')
      .leftJoinAndSelect('resolution.relatedRequests', 'relatedRequest')
      .where('meeting.id = :id', { id })
      .orderBy('resolution.resolutionNumber', 'ASC')
      .getOne();

    if (!meeting) {
      throw new NotFoundException(`Reunión ${id} no encontrada.`);
    }

    return meeting;
  }

  async update(id: string, dto: UpdateMeetingDto): Promise<CommitteeMinute> {
    return this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(CommitteeMinute, {
        where: { id },
        relations: { attendees: true },
      });
      if (!existing) {
        throw new NotFoundException(`Reunión ${id} no encontrada.`);
      }

      const nextYear = dto.year ?? existing.year;
      const nextMinuteNumber = dto.minuteNumber ?? existing.minuteNumber;

      if (
        nextYear !== existing.year ||
        nextMinuteNumber !== existing.minuteNumber
      ) {
        const duplicate = await manager.findOne(CommitteeMinute, {
          where: { year: nextYear, minuteNumber: nextMinuteNumber },
        });
        if (duplicate && duplicate.id !== id) {
          throw new ConflictException(
            `Ya existe el Acta No. ${nextMinuteNumber} para el año ${nextYear}.`,
          );
        }
      }

      existing.year = nextYear;
      existing.minuteNumber = nextMinuteNumber;
      if (dto.sessionDate !== undefined) {
        existing.sessionDate = new Date(dto.sessionDate);
      }
      if (dto.status !== undefined) {
        existing.status = dto.status;
      }
      if (dto.agendaSummary !== undefined) {
        existing.agendaSummary = dto.agendaSummary.trim() || null;
      }
      if (dto.attendeeIds !== undefined) {
        existing.attendees = await this.resolveAttendees(
          manager,
          dto.attendeeIds,
        );
      }

      await manager.save(CommitteeMinute, existing);
      return this.findOne(id, manager);
    });
  }

  async remove(id: string): Promise<void> {
    const existing = await this.meetingRepo.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Reunión ${id} no encontrada.`);
    }
    await this.meetingRepo.softRemove(existing);
  }

  private async resolveAttendees(
    manager: EntityManager,
    attendeeIds?: number[],
  ): Promise<Worker[]> {
    if (!attendeeIds?.length) {
      return [];
    }
    const uniqueIds = [...new Set(attendeeIds)];
    const workers = await manager.find(Worker, {
      where: { id: In(uniqueIds) },
    });
    if (workers.length !== uniqueIds.length) {
      throw new NotFoundException(
        'Uno o más trabajadores asistentes no fueron encontrados.',
      );
    }
    return workers;
  }
}
