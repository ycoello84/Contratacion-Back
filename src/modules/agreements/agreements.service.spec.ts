import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { vi } from 'vitest';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { CommitteeMinute } from '../contracting/entities/committee-minute.entity.js';
import { CommitteeResolution } from '../contracting/entities/committee-resolution.entity.js';
import { ContractRequest } from '../contracting/entities/contract-request.entity.js';
import { RequestStatus } from '../contracting/enums/contracting.enums.js';
import { AgreementsService } from './agreements.service.js';
import {
  MeetingStatus,
  OfcDecisionStatus,
  ResolutionType,
} from './enums/agreement.enums.js';

describe('AgreementsService', () => {
  let service: AgreementsService;
  let agreementRepo: {
    findOne: ReturnType<typeof vi.fn>;
    softRemove: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let manager: {
    findOne: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let dataSource: {
    manager: unknown;
    transaction: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    agreementRepo = {
      findOne: vi.fn(),
      softRemove: vi.fn(),
      createQueryBuilder: vi.fn(),
    };

    manager = {
      findOne: vi.fn(),
      find: vi.fn(),
      create: vi.fn((_entity, data) => ({ ...data })),
      save: vi.fn((_entity, data) =>
        Promise.resolve({ id: 'agreement-uuid-1', ...data }),
      ),
      createQueryBuilder: vi.fn(),
    };

    dataSource = {
      manager,
      transaction: vi.fn(
        async (cb: (m: EntityManager) => Promise<unknown>) =>
          cb(manager as unknown as EntityManager),
      ),
    };

    service = new AgreementsService(
      agreementRepo as unknown as Repository<CommitteeResolution>,
      dataSource as unknown as DataSource,
    );
  });

  it('crea un acuerdo de elevación a empresa con consecutivo automático y sincroniza el contrato', async () => {
    const meeting = {
      id: 'meeting-uuid-1',
      year: 2026,
      minuteNumber: 1,
      sessionDate: new Date('2026-01-05'),
      status: MeetingStatus.IN_SESSION,
    } as CommitteeMinute;

    const contract = {
      id: 'contract-uuid-1',
      ecieInternalCode: 'ECIE 2026-20-01',
      approvalStatus: RequestStatus.PENDING_UEB_CC,
      uebMinuteId: null,
    } as ContractRequest;

    const maxQb = {
      setLock: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ max: 1 }),
    };

    manager.findOne
      .mockResolvedValueOnce(meeting) // minute lookup
      .mockResolvedValueOnce(null) // duplicate check
      .mockResolvedValueOnce({
        id: 'agreement-uuid-1',
        minuteId: meeting.id,
        year: 2026,
        resolutionNumber: 2,
        resolutionType: ResolutionType.ELEVATE_TO_COMPANY,
        ofcDecisionStatus: OfcDecisionStatus.PENDING_OFC,
        relatedRequests: [contract],
      }); // final findOne
    manager.createQueryBuilder.mockReturnValueOnce(maxQb);
    manager.find.mockResolvedValueOnce([contract]);

    const result = await service.create({
      minuteId: meeting.id,
      resolutionType: ResolutionType.ELEVATE_TO_COMPANY,
      description: 'Elevar a la empresa el contrato ECIE 2026-20-01 con GEYSEL.',
      dueDate: '2026-01-08',
      contractRequestIds: [contract.id],
    });

    expect(result.resolutionNumber).toBe(2);
    expect(result.ofcDecisionStatus).toBe(OfcDecisionStatus.PENDING_OFC);
    expect(contract.approvalStatus).toBe(RequestStatus.PENDING_COMPANY);
    expect(contract.uebMinuteId).toBe(meeting.id);
  });

  it('rechaza acuerdos cuya fecha de cumplimiento sea anterior a la fecha de la reunión', async () => {
    manager.findOne.mockResolvedValueOnce({
      id: 'meeting-uuid-39',
      year: 2026,
      minuteNumber: 39,
      sessionDate: new Date('2026-10-12'),
      status: MeetingStatus.IN_SESSION,
    });

    await expect(
      service.create({
        minuteId: 'meeting-uuid-39',
        description: 'Aprobar contrato ECIE 2026-20-51.',
        dueDate: '2025-10-14',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('lanza ConflictException si el número de acuerdo ya existe en la misma reunión', async () => {
    manager.findOne
      .mockResolvedValueOnce({
        id: 'meeting-uuid-1',
        year: 2026,
        minuteNumber: 1,
        sessionDate: new Date('2026-01-05'),
        status: MeetingStatus.IN_SESSION,
      })
      .mockResolvedValueOnce({ id: 'duplicate-agreement' });

    await expect(
      service.create({
        minuteId: 'meeting-uuid-1',
        resolutionNumber: 2,
        description: 'Acuerdo duplicado.',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('propaga la aprobación OFC al contrato vinculado al registrar dictamen OFC', async () => {
    const contract = {
      id: 'contract-uuid-1',
      approvalStatus: RequestStatus.PENDING_COMPANY,
    } as ContractRequest;

    const agreement = {
      id: 'agreement-uuid-1',
      resolutionType: ResolutionType.ELEVATE_TO_COMPANY,
      ofcDecisionStatus: OfcDecisionStatus.PENDING_OFC,
      ofcMinuteNumber: null,
      ofcResolutionNumber: null,
      ofcDecisionDate: null,
      remarks: 'falta certifico firmado OFC',
      relatedRequests: [contract],
    } as CommitteeResolution;

    manager.findOne
      .mockResolvedValueOnce(agreement)
      .mockResolvedValueOnce(agreement);

    const result = await service.registerOfcDecision('agreement-uuid-1', {
      ofcDecisionStatus: OfcDecisionStatus.APPROVED_OFC,
      ofcMinuteNumber: 12,
      ofcResolutionNumber: 117,
      ofcDecisionDate: '2026-04-01',
      remarks: 'Certifico OFC recibido',
    });

    expect(result.ofcDecisionStatus).toBe(OfcDecisionStatus.APPROVED_OFC);
    expect(result.ofcMinuteNumber).toBe(12);
    expect(result.ofcResolutionNumber).toBe(117);
    expect(contract.approvalStatus).toBe(RequestStatus.APPROVED_COMPANY);
  });

  it('lanza NotFoundException al consultar acuerdos de una reunión inexistente', async () => {
    manager.findOne.mockResolvedValueOnce(null);

    await expect(service.findByMeeting('missing-meeting-id')).rejects.toThrow(
      NotFoundException,
    );
  });
});
