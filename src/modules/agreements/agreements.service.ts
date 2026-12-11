import {
  BadRequestException,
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
import { CommitteeMinute } from '../contracting/entities/committee-minute.entity.js';
import { CommitteeResolution } from '../contracting/entities/committee-resolution.entity.js';
import { ContractRequest } from '../contracting/entities/contract-request.entity.js';
import { RequestStatus } from '../contracting/enums/contracting.enums.js';
import { Worker } from '../workers/entities/worker.entity.js';
import { BulkCreateAgreementsDto } from './dto/bulk-create-agreements.dto.js';
import { CreateAgreementDto } from './dto/create-agreement.dto.js';
import { CreateMeetingAgreementDto } from './dto/create-meeting-agreement.dto.js';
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

export interface AgreementComplianceSummary {
  year: number;
  total: number;
  byStatus: Record<ResolutionStatus, number>;
  overdueCount: number;
  pendingOfcCertificateCount: number;
  complianceRatePercent: number;
}

@Injectable()
export class AgreementsService {
  constructor(
    @InjectRepository(CommitteeResolution)
    private readonly agreementRepo: Repository<CommitteeResolution>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateAgreementDto): Promise<CommitteeResolution> {
    return this.dataSource.transaction(async (manager) =>
      this.createWithManager(manager, dto.minuteId, dto),
    );
  }

  async createForMeeting(
    meetingId: string,
    dto: CreateMeetingAgreementDto,
  ): Promise<CommitteeResolution> {
    return this.dataSource.transaction(async (manager) =>
      this.createWithManager(manager, meetingId, dto),
    );
  }

  async createBulkForMeeting(
    meetingId: string,
    dto: BulkCreateAgreementsDto,
  ): Promise<CommitteeResolution[]> {
    return this.dataSource.transaction(async (manager) => {
      const created: CommitteeResolution[] = [];
      for (const item of dto.agreements) {
        const saved = await this.createWithManager(manager, meetingId, item);
        created.push(saved);
      }
      return created;
    });
  }

  async findAll(
    query: FindAgreementsQueryDto,
  ): Promise<PaginatedResult<CommitteeResolution>> {
    const qb = this.agreementRepo
      .createQueryBuilder('agreement')
      .leftJoinAndSelect('agreement.minute', 'minute')
      .leftJoinAndSelect('agreement.responsibleWorker', 'worker')
      .leftJoinAndSelect('agreement.relatedRequests', 'request');

    if (query.minuteId) {
      qb.andWhere('agreement.minuteId = :minuteId', {
        minuteId: query.minuteId,
      });
    }
    if (query.year !== undefined) {
      qb.andWhere('agreement.year = :year', { year: query.year });
    }
    if (query.minuteNumber !== undefined) {
      qb.andWhere('minute.minuteNumber = :minuteNumber', {
        minuteNumber: query.minuteNumber,
      });
    }
    if (query.resolutionNumber !== undefined) {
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
      qb.andWhere('agreement.dueDate >= :dueDateFrom', {
        dueDateFrom: query.dueDateFrom,
      });
    }
    if (query.dueDateTo) {
      qb.andWhere('agreement.dueDate <= :dueDateTo', {
        dueDateTo: query.dueDateTo,
      });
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

  async findByMeeting(meetingId: string): Promise<CommitteeResolution[]> {
    const meeting = await this.dataSource.manager.findOne(CommitteeMinute, {
      where: { id: meetingId },
    });
    if (!meeting) {
      throw new NotFoundException(`La reunión con ID ${meetingId} no existe.`);
    }

    return this.agreementRepo
      .createQueryBuilder('agreement')
      .leftJoinAndSelect('agreement.minute', 'minute')
      .leftJoinAndSelect('agreement.responsibleWorker', 'worker')
      .leftJoinAndSelect('agreement.relatedRequests', 'request')
      .where('agreement.minuteId = :meetingId', { meetingId })
      .orderBy('agreement.resolutionNumber', 'ASC')
      .addOrderBy('agreement.createdAt', 'ASC')
      .getMany();
  }

  async findOne(
    id: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<CommitteeResolution> {
    const agreement = await manager.findOne(CommitteeResolution, {
      where: { id },
      relations: {
        minute: true,
        responsibleWorker: true,
        relatedRequests: true,
      },
    });
    if (!agreement) {
      throw new NotFoundException(`Acuerdo ${id} no encontrado.`);
    }
    return agreement;
  }

  async update(
    id: string,
    dto: UpdateAgreementDto,
  ): Promise<CommitteeResolution> {
    return this.dataSource.transaction(async (manager) => {
      const existing = await this.findOne(id, manager);
      const sessionDateStr = this.toIsoDate(existing.minute.sessionDate);

      if (dto.dueDate && dto.dueDate < sessionDateStr) {
        throw new BadRequestException(
          `La fecha de cumplimiento (${dto.dueDate}) no puede ser anterior a la fecha de la reunión (${sessionDateStr}).`,
        );
      }

      if (dto.responsibleWorkerId !== undefined) {
        const worker = await manager.findOne(Worker, {
          where: { id: dto.responsibleWorkerId },
        });
        if (!worker) {
          throw new NotFoundException(
            `El trabajador responsable #${dto.responsibleWorkerId} no existe.`,
          );
        }
        existing.responsibleWorkerId = worker.id;
        existing.responsibleWorker = worker;
      }

      if (
        dto.resolutionNumber !== undefined &&
        dto.resolutionNumber !== existing.resolutionNumber
      ) {
        const duplicate = await manager.findOne(CommitteeResolution, {
          where: {
            minuteId: existing.minuteId,
            resolutionNumber: dto.resolutionNumber,
          },
        });
        if (duplicate && duplicate.id !== id) {
          throw new ConflictException(
            `El Acuerdo No. ${dto.resolutionNumber} ya existe dentro del Acta No. ${existing.minute.minuteNumber}.`,
          );
        }
        existing.resolutionNumber = dto.resolutionNumber;
      }

      if (dto.agendaItem !== undefined) {
        existing.agendaItem = dto.agendaItem;
      }
      if (dto.resolutionType !== undefined) {
        existing.resolutionType = dto.resolutionType;
      }
      if (dto.description !== undefined) {
        existing.description = dto.description.trim();
      }
      if (dto.responsible !== undefined) {
        existing.responsible = dto.responsible;
      }
      if (dto.dueDate !== undefined) {
        existing.dueDate = new Date(dto.dueDate);
      }
      if (dto.status !== undefined) {
        existing.status = dto.status;
      }
      if (dto.ofcDecisionStatus !== undefined) {
        existing.ofcDecisionStatus = dto.ofcDecisionStatus;
      }
      if (dto.remarks !== undefined) {
        existing.remarks = dto.remarks;
      }

      if (dto.contractRequestIds !== undefined) {
        existing.relatedRequests = await this.resolveContracts(
          manager,
          dto.contractRequestIds,
        );
      }

      await manager.save(CommitteeResolution, existing);
      return this.findOne(id, manager);
    });
  }

  async updateStatus(
    id: string,
    dto: UpdateAgreementStatusDto,
  ): Promise<CommitteeResolution> {
    return this.dataSource.transaction(async (manager) => {
      const agreement = await this.findOne(id, manager);
      agreement.status = dto.status;

      if (
        dto.status !== ResolutionStatus.DRAFT &&
        agreement.resolutionNumber === null
      ) {
        agreement.resolutionNumber = await this.getNextResolutionNumber(
          manager,
          agreement.year,
        );
      }

      if (dto.status === ResolutionStatus.FULFILLED) {
        agreement.completedDate = dto.completedDate
          ? new Date(dto.completedDate)
          : new Date();
      } else if (
        dto.status === ResolutionStatus.PENDING ||
        dto.status === ResolutionStatus.DRAFT
      ) {
        agreement.completedDate = null;
      }

      if (dto.remarks !== undefined) {
        agreement.remarks = dto.remarks;
      }

      await manager.save(CommitteeResolution, agreement);

      if (
        agreement.resolutionType === ResolutionType.CANCEL_CONTRACT &&
        dto.status === ResolutionStatus.FULFILLED &&
        agreement.relatedRequests.length > 0
      ) {
        for (const req of agreement.relatedRequests) {
          req.approvalStatus = RequestStatus.CANCELLED;
          await manager.save(ContractRequest, req);
        }
      }

      return this.findOne(id, manager);
    });
  }

  async registerOfcDecision(
    id: string,
    dto: RegisterOfcDecisionDto,
  ): Promise<CommitteeResolution> {
    return this.dataSource.transaction(async (manager) => {
      const agreement = await this.findOne(id, manager);
      agreement.ofcDecisionStatus = dto.ofcDecisionStatus;
      agreement.ofcMinuteNumber =
        dto.ofcMinuteNumber ?? agreement.ofcMinuteNumber;
      agreement.ofcResolutionNumber =
        dto.ofcResolutionNumber ?? agreement.ofcResolutionNumber;
      agreement.ofcDecisionDate = dto.ofcDecisionDate
        ? new Date(dto.ofcDecisionDate)
        : agreement.ofcDecisionDate;

      if (dto.remarks !== undefined) {
        agreement.remarks = dto.remarks;
      }

      await manager.save(CommitteeResolution, agreement);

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

  async getComplianceSummary(
    year: number,
  ): Promise<AgreementComplianceSummary> {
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

    const byStatus: Record<ResolutionStatus, number> = {
      [ResolutionStatus.DRAFT]: 0,
      [ResolutionStatus.PENDING]: 0,
      [ResolutionStatus.FULFILLED]: 0,
      [ResolutionStatus.UNFULFILLED]: 0,
    };

    let total = 0;
    for (const r of rows) {
      const n = Number(r.count);
      byStatus[r.status] = n;
      total += n;
    }

    const activeTotal = total - byStatus[ResolutionStatus.DRAFT];

    return {
      year,
      total,
      byStatus,
      overdueCount,
      pendingOfcCertificateCount,
      complianceRatePercent:
        activeTotal > 0
          ? Number(
              ((byStatus[ResolutionStatus.FULFILLED] / activeTotal) * 100).toFixed(2),
            )
          : 0,
    };
  }

  async remove(id: string): Promise<void> {
    const existing = await this.agreementRepo.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Acuerdo ${id} no encontrado.`);
    }
    await this.agreementRepo.softRemove(existing);
  }

  private async createWithManager(
    manager: EntityManager,
    minuteId: string,
    dto: CreateMeetingAgreementDto,
  ): Promise<CommitteeResolution> {
    const minute = await manager.findOne(CommitteeMinute, {
      where: { id: minuteId },
    });
    if (!minute) {
      throw new NotFoundException(`La reunión con ID ${minuteId} no existe.`);
    }
    if (minute.status === MeetingStatus.CANCELLED) {
      throw new BadRequestException(
        'No se pueden registrar acuerdos en una reunión cancelada.',
      );
    }

    const sessionDateStr = this.toIsoDate(minute.sessionDate);
    if (dto.dueDate && dto.dueDate < sessionDateStr) {
      throw new BadRequestException(
        `La fecha de cumplimiento (${dto.dueDate}) no puede ser anterior a la fecha de la reunión (${sessionDateStr}).`,
      );
    }

    if (dto.responsibleWorkerId !== undefined) {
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
      resolutionNumber = await this.getNextResolutionNumber(
        manager,
        minute.year,
      );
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

    const relatedRequests = await this.resolveContracts(
      manager,
      dto.contractRequestIds,
    );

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
        (isElevated
          ? OfcDecisionStatus.PENDING_OFC
          : OfcDecisionStatus.NOT_APPLICABLE),
      remarks: dto.remarks ?? null,
      relatedRequests,
    });

    const saved = await manager.save(CommitteeResolution, agreement);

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
  }

  private async getNextResolutionNumber(
    manager: EntityManager,
    year: number,
  ): Promise<number> {
    const rawMax = await manager
      .createQueryBuilder(CommitteeResolution, 'r')
      .setLock('pessimistic_write')
      .select('MAX(r.resolutionNumber)', 'max')
      .where('r.year = :year', { year })
      .getRawOne<{ max: number | null }>();
    return (Number(rawMax?.max) || 0) + 1;
  }

  private async resolveContracts(
    manager: EntityManager,
    contractRequestIds?: string[],
  ): Promise<ContractRequest[]> {
    if (!contractRequestIds?.length) {
      return [];
    }
    const uniqueIds = [...new Set(contractRequestIds)];
    const requests = await manager.find(ContractRequest, {
      where: { id: In(uniqueIds) },
    });
    if (requests.length !== uniqueIds.length) {
      throw new NotFoundException(
        'Uno o más contratos indicados no fueron encontrados.',
      );
    }
    return requests;
  }

  private toIsoDate(date: Date | string): string {
    return typeof date === 'string'
      ? date.slice(0, 10)
      : date.toISOString().slice(0, 10);
  }
}
