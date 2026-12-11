import { ConflictException, NotFoundException } from '@nestjs/common';
import { vi } from 'vitest';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import {
  MeetingStatus,
  ResolutionStatus,
  ResolutionType,
} from '../agreements/enums/agreement.enums.js';
import { CommitteeMinute } from '../contracting/entities/committee-minute.entity.js';
import { CommitteeResolution } from '../contracting/entities/committee-resolution.entity.js';
import { MeetingsService } from './meetings.service.js';

describe('MeetingsService', () => {
  let service: MeetingsService;
  let meetingRepo: {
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
    meetingRepo = {
      findOne: vi.fn(),
      softRemove: vi.fn(),
      createQueryBuilder: vi.fn(),
    };

    manager = {
      findOne: vi.fn(),
      find: vi.fn(),
      create: vi.fn((_entity, data) => ({ ...data })),
      save: vi.fn((_entity, data) => Promise.resolve({ id: 'meeting-uuid-1', ...data })),
      createQueryBuilder: vi.fn(),
    };

    dataSource = {
      manager,
      transaction: vi.fn(
        async (cb: (m: EntityManager) => Promise<unknown>) =>
          cb(manager as unknown as EntityManager),
      ),
    };

    service = new MeetingsService(
      meetingRepo as unknown as Repository<CommitteeMinute>,
      dataSource as unknown as DataSource,
    );
  });

  it('crea una reunión con consecutivo automático y su acuerdo de Orden del Día', async () => {
    const maxMinuteQb = {
      setLock: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ max: 3 }),
    };
    const maxResQb = {
      setLock: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ max: 8 }),
    };
    const findOneQb = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue({
        id: 'meeting-uuid-1',
        year: 2026,
        minuteNumber: 4,
        status: MeetingStatus.IN_SESSION,
        resolutions: [
          {
            resolutionNumber: 9,
            resolutionType: ResolutionType.AGENDA_APPROVAL,
            status: ResolutionStatus.FULFILLED,
          },
        ],
      }),
    };

    manager.createQueryBuilder
      .mockReturnValueOnce(maxMinuteQb)
      .mockReturnValueOnce(maxResQb)
      .mockReturnValueOnce(findOneQb);

    const result = await service.create({
      year: 2026,
      sessionDate: '2026-01-26',
    });

    expect(result.minuteNumber).toBe(4);
    expect(manager.save).toHaveBeenCalledWith(
      CommitteeResolution,
      expect.objectContaining({
        minuteId: 'meeting-uuid-1',
        year: 2026,
        resolutionNumber: 9,
        resolutionType: ResolutionType.AGENDA_APPROVAL,
        status: ResolutionStatus.FULFILLED,
      }),
    );
  });

  it('crea el acuerdo inicial en estado DRAFT sin número si la reunión está SCHEDULED', async () => {
    const findOneQb = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue({
        id: 'meeting-uuid-41',
        year: 2026,
        minuteNumber: 41,
        status: MeetingStatus.SCHEDULED,
        resolutions: [],
      }),
    };

    manager.findOne.mockResolvedValueOnce(null);
    manager.createQueryBuilder.mockReturnValueOnce(findOneQb);

    await service.create({
      year: 2026,
      minuteNumber: 41,
      sessionDate: '2026-10-26',
      status: MeetingStatus.SCHEDULED,
    });

    expect(manager.save).toHaveBeenCalledWith(
      CommitteeResolution,
      expect.objectContaining({
        resolutionNumber: null,
        status: ResolutionStatus.DRAFT,
        resolutionType: ResolutionType.AGENDA_APPROVAL,
      }),
    );
  });

  it('lanza ConflictException si ya existe el mismo número de acta en el mismo año', async () => {
    manager.findOne.mockResolvedValueOnce({ id: 'existing-id' });

    await expect(
      service.create({
        year: 2026,
        minuteNumber: 1,
        sessionDate: '2026-01-05',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('lanza NotFoundException al eliminar una reunión inexistente', async () => {
    meetingRepo.findOne.mockResolvedValueOnce(null);

    await expect(service.remove('non-existent-id')).rejects.toThrow(
      NotFoundException,
    );
  });
});
