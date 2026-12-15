import { vi } from 'vitest';
import type { DataSource, Repository } from 'typeorm';
import { Company } from '../../companies/entities/company.entity.js';
import {
  ContractRequestSortBy,
  DEFAULT_CONTRACT_REQUESTS_LIMIT,
  FindContractRequestsQueryDto,
  SortOrder,
} from '../dto/find-contract-requests-query.dto.js';
import { ContractRequest } from '../entities/contract-request.entity.js';
import { ContractType } from '../entities/contract-type.entity.js';
import { Counterparty } from '../entities/counterparty.entity.js';
import { SpecializedArea } from '../entities/specialized-area.entity.js';
import {
  AmountType,
  EconomyArchiveStatus,
  InstrumentCategory,
  RequestStatus,
  ValidityType,
} from '../enums/contracting.enums.js';
import { ContractRequestService } from './contract-request.service.js';

interface MockQueryBuilder {
  leftJoinAndSelect: ReturnType<typeof vi.fn>;
  andWhere: ReturnType<typeof vi.fn>;
  orderBy: ReturnType<typeof vi.fn>;
  addOrderBy: ReturnType<typeof vi.fn>;
  take: ReturnType<typeof vi.fn>;
  skip: ReturnType<typeof vi.fn>;
  getManyAndCount: ReturnType<typeof vi.fn>;
}

describe('ContractRequestService.findAll', () => {
  let service: ContractRequestService;
  let qb: MockQueryBuilder;
  let requestRepo: {
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let companyRepo: {
    find: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    qb = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
    };

    requestRepo = {
      createQueryBuilder: vi.fn().mockReturnValue(qb),
    };

    companyRepo = {
      find: vi.fn().mockResolvedValue([]),
    };

    service = new ContractRequestService(
      requestRepo as unknown as Repository<ContractRequest>,
      {} as Repository<Counterparty>,
      {} as Repository<ContractType>,
      {} as Repository<SpecializedArea>,
      companyRepo as unknown as Repository<Company>,
      {} as DataSource,
    );
  });

  it('usa paginado de 10 elementos por defecto y orden determinístico por año y consecutivo', async () => {
    const mockItems = Array.from({ length: 10 }, (_, idx) => ({
      id: `req-${idx + 1}`,
    })) as ContractRequest[];
    qb.getManyAndCount.mockResolvedValue([mockItems, 317]);

    const query = new FindContractRequestsQueryDto();
    expect(query.limit).toBe(DEFAULT_CONTRACT_REQUESTS_LIMIT);
    expect(query.limit).toBe(10);

    const result = await service.findAll(query);

    expect(qb.orderBy).toHaveBeenCalledWith('request.registrationYear', SortOrder.DESC);
    expect(qb.addOrderBy).toHaveBeenCalledWith('request.consecutiveNumber', SortOrder.DESC);
    expect(qb.take).toHaveBeenCalledWith(10);
    expect(qb.skip).toHaveBeenCalledWith(0);
    expect(result.meta).toEqual({
      total: 317,
      page: 1,
      limit: 10,
      totalPages: 32,
    });
    expect(result.data).toHaveLength(10);
  });

  it('aplica paginado personalizado correctamente', async () => {
    qb.getManyAndCount.mockResolvedValue([[], 45]);

    const query = new FindContractRequestsQueryDto();
    query.page = 3;
    query.limit = 15;

    const result = await service.findAll(query);

    expect(qb.take).toHaveBeenCalledWith(15);
    expect(qb.skip).toHaveBeenCalledWith(30);
    expect(result.meta).toEqual({
      total: 45,
      page: 3,
      limit: 15,
      totalPages: 3,
    });
  });

  it('aplica búsqueda ampliada y todos los filtros combinables', async () => {
    const query = new FindContractRequestsQueryDto();
    query.search = '  CUPET  ';
    query.counterpartyId = '11111111-1111-1111-1111-111111111111';
    query.contractTypeId = '22222222-2222-2222-2222-222222222222';
    query.specializedAreaId = '33333333-3333-3333-3333-333333333333';
    query.parentContractId = '44444444-4444-4444-4444-444444444444';
    query.uebMinuteId = '55555555-5555-5555-5555-555555555555';
    query.instrumentCategory = InstrumentCategory.ADDENDUM;
    query.approvalStatus = RequestStatus.APPROVED_COMPANY;
    query.economyArchiveStatus = EconomyArchiveStatus.ARCHIVED_OK;
    query.amountType = AmountType.FIXED_AMOUNT;
    query.validityType = ValidityType.SPECIFIC_DATE;
    query.registrationYear = 2026;
    query.consecutiveNumber = 12;
    query.currency = 'cup';
    query.uebEntryDateFrom = '2026-01-01';
    query.uebEntryDateTo = '2026-12-31';
    query.signatureDateFrom = '2026-02-01';
    query.signatureDateTo = '2026-11-30';
    query.expirationDateFrom = '2026-06-01';
    query.expirationDateTo = '2027-06-01';
    query.minAmount = 1000;
    query.maxAmount = 50000;
    query.expiredOnly = true;

    await service.findAll(query);

    expect(qb.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('counterparty.officialName LIKE :search'),
      { search: '%CUPET%' },
    );
    expect(qb.andWhere).toHaveBeenCalledWith('request.counterpartyId = :counterpartyId', {
      counterpartyId: query.counterpartyId,
    });
    expect(qb.andWhere).toHaveBeenCalledWith('request.parentContractId = :parentContractId', {
      parentContractId: query.parentContractId,
    });
    expect(qb.andWhere).toHaveBeenCalledWith('request.instrumentCategory = :instrumentCategory', {
      instrumentCategory: InstrumentCategory.ADDENDUM,
    });
    expect(qb.andWhere).toHaveBeenCalledWith('request.economyArchiveStatus = :economyArchiveStatus', {
      economyArchiveStatus: EconomyArchiveStatus.ARCHIVED_OK,
    });
    expect(qb.andWhere).toHaveBeenCalledWith('request.consecutiveNumber = :consecutiveNumber', {
      consecutiveNumber: 12,
    });
    expect(qb.andWhere).toHaveBeenCalledWith('request.currency = :currency', {
      currency: 'CUP',
    });
    expect(qb.andWhere).toHaveBeenCalledWith('request.amount >= :minAmount', {
      minAmount: 1000,
    });
    expect(qb.andWhere).toHaveBeenCalledWith('request.amount <= :maxAmount', {
      maxAmount: 50000,
    });
    expect(qb.andWhere).toHaveBeenCalledWith(
      'request.expirationDate IS NOT NULL AND request.expirationDate < :today AND request.approvalStatus != :cancelledStatus',
      expect.objectContaining({ cancelledStatus: RequestStatus.CANCELLED }),
    );
  });

  it('permite ordenamiento personalizado por campo y dirección', async () => {
    const query = new FindContractRequestsQueryDto();
    query.sortBy = ContractRequestSortBy.AMOUNT;
    query.sortOrder = SortOrder.ASC;

    await service.findAll(query);

    expect(qb.orderBy).toHaveBeenCalledWith('request.amount', SortOrder.ASC);
    expect(qb.addOrderBy).toHaveBeenCalledWith('request.consecutiveNumber', SortOrder.DESC);
  });

  it('adjunta el id y nombre de la empresa (company) correspondiente a cada contrato', async () => {
    const reqMatched = {
      id: 'req-1',
      counterparty: {
        officialName: 'Servicios Especializados de Protección S.A., UEB SEPSA Holguín',
        acronym: 'SEPSA Holguín',
        taxOrReeupCode: null,
      },
    } as unknown as ContractRequest;

    const reqUnmatched = {
      id: 'req-2',
      counterparty: {
        officialName: 'Entidad Sin Registro En Companies',
        acronym: null,
        taxOrReeupCode: null,
      },
    } as unknown as ContractRequest;

    qb.getManyAndCount.mockResolvedValue([[reqMatched, reqUnmatched], 2]);
    companyRepo.find.mockResolvedValue([
      {
        id: 4,
        businessName:
          'SERVICIOS ESPECIALIZADOS DE PROTECCION S.A, Unidad Empresarial de Base SEPSA Holguín',
        acronym: 'SEPSA',
        taxId: 'SS-001-2000',
      },
    ]);

    const result = await service.findAll(new FindContractRequestsQueryDto());

    expect(result.data[0].company).toEqual({
      id: 4,
      name: 'SERVICIOS ESPECIALIZADOS DE PROTECCION S.A, Unidad Empresarial de Base SEPSA Holguín',
    });
    expect(result.data[1].company).toBeNull();
  });
});
