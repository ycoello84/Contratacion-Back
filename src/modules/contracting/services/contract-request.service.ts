import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  buildPaginatedResult,
  DEFAULT_PAGE,
  PaginatedResult,
} from '../../../common/dto/pagination.dto.js';
import { Company } from '../../companies/entities/company.entity.js';
import { CreateContractRequestDto } from '../dto/create-contract-request.dto.js';
import {
  ContractRequestSortBy,
  DEFAULT_CONTRACT_REQUESTS_LIMIT,
  FindContractRequestsQueryDto,
  SortOrder,
} from '../dto/find-contract-requests-query.dto.js';
import { UpdateContractRequestDto } from '../dto/update-contract-request.dto.js';
import { ContractRequest } from '../entities/contract-request.entity.js';
import { ContractType } from '../entities/contract-type.entity.js';
import { Counterparty } from '../entities/counterparty.entity.js';
import { SpecializedArea } from '../entities/specialized-area.entity.js';
import {
  AmountType,
  InstrumentCategory,
  RequestStatus,
} from '../enums/contracting.enums.js';

export interface ContractRequestCompanySummary {
  id: number;
  name: string;
}

export type ContractRequestListItem = ContractRequest & {
  company: ContractRequestCompanySummary | null;
};

const normalizeCompanyKey = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^(la|el|los|las)\s+/i, '')
    .replace(/\bunidad empresarial de base\b/g, 'ueb')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const SORT_COLUMN_MAP: Record<ContractRequestSortBy, string> = {
  [ContractRequestSortBy.REGISTRATION_YEAR]: 'request.registrationYear',
  [ContractRequestSortBy.CONSECUTIVE_NUMBER]: 'request.consecutiveNumber',
  [ContractRequestSortBy.ECIE_INTERNAL_CODE]: 'request.ecieInternalCode',
  [ContractRequestSortBy.UEB_ENTRY_DATE]: 'request.uebEntryDate',
  [ContractRequestSortBy.SIGNATURE_DATE]: 'request.signatureDate',
  [ContractRequestSortBy.EXPIRATION_DATE]: 'request.expirationDate',
  [ContractRequestSortBy.AMOUNT]: 'request.amount',
  [ContractRequestSortBy.CREATED_AT]: 'request.createdAt',
};

/**
 * Servicio de dominio para la gestión de solicitudes de contrato.
 * Implementa validaciones de negocio (jerarquía padre-hijo, coherencia de montos)
 * y operaciones atómicas mediante transacciones explícitas.
 */
@Injectable()
export class ContractRequestService {
  constructor(
    @InjectRepository(ContractRequest)
    private readonly requestRepo: Repository<ContractRequest>,
    @InjectRepository(Counterparty)
    private readonly counterpartyRepo: Repository<Counterparty>,
    @InjectRepository(ContractType)
    private readonly contractTypeRepo: Repository<ContractType>,
    @InjectRepository(SpecializedArea)
    private readonly specializedAreaRepo: Repository<SpecializedArea>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Crea una nueva solicitud validando unicidad de código ECIE, reglas de jerarquía
   * documental y coherencia entre modalidad de valor y monto numérico.
   */
  async create(dto: CreateContractRequestDto): Promise<ContractRequest> {
    const existing = await this.requestRepo.findOne({
      where: { ecieInternalCode: dto.ecieInternalCode },
    });
    if (existing) {
      throw new ConflictException(
        `El código interno ${dto.ecieInternalCode} ya se encuentra registrado.`,
      );
    }

    if (
      dto.instrumentCategory !== InstrumentCategory.MASTER_CONTRACT &&
      !dto.parentContractId
    ) {
      throw new BadRequestException(
        'Un Contrato Específico o Suplemento debe estar vinculado a un Contrato Principal (parentContractId).',
      );
    }

    if (dto.amountType !== AmountType.FIXED_AMOUNT && dto.amount != null) {
      throw new BadRequestException(
        'Los contratos de tipo SUMMATION o NO_VALUE_REFERRED no deben tener un monto fijo asignado.',
      );
    }

    const entity = this.requestRepo.create(dto);
    return this.requestRepo.save(entity);
  }

  async findAll(
    query: FindContractRequestsQueryDto,
  ): Promise<PaginatedResult<ContractRequestListItem>> {
    const page = query.page ?? DEFAULT_PAGE;
    const limit = query.limit ?? DEFAULT_CONTRACT_REQUESTS_LIMIT;
    const skip = (page - 1) * limit;

    const qb = this.requestRepo
      .createQueryBuilder('request')
      .leftJoinAndSelect('request.counterparty', 'counterparty')
      .leftJoinAndSelect('request.contractType', 'contractType')
      .leftJoinAndSelect('request.specializedArea', 'specializedArea')
      .leftJoinAndSelect('request.parentContract', 'parentContract');

    const trimmedSearch = query.search?.trim();
    if (trimmedSearch) {
      qb.andWhere(
        '(request.ecieInternalCode LIKE :search OR request.subject LIKE :search OR request.counterpartyContractNumber LIKE :search OR request.uebMinutesReference LIKE :search OR request.remarks LIKE :search OR counterparty.officialName LIKE :search OR counterparty.acronym LIKE :search)',
        { search: `%${trimmedSearch}%` },
      );
    }

    if (query.counterpartyId) {
      qb.andWhere('request.counterpartyId = :counterpartyId', {
        counterpartyId: query.counterpartyId,
      });
    }

    if (query.contractTypeId) {
      qb.andWhere('request.contractTypeId = :contractTypeId', {
        contractTypeId: query.contractTypeId,
      });
    }

    if (query.specializedAreaId) {
      qb.andWhere('request.specializedAreaId = :specializedAreaId', {
        specializedAreaId: query.specializedAreaId,
      });
    }

    if (query.parentContractId) {
      qb.andWhere('request.parentContractId = :parentContractId', {
        parentContractId: query.parentContractId,
      });
    }

    if (query.uebMinuteId) {
      qb.andWhere('request.uebMinuteId = :uebMinuteId', {
        uebMinuteId: query.uebMinuteId,
      });
    }

    if (query.instrumentCategory) {
      qb.andWhere('request.instrumentCategory = :instrumentCategory', {
        instrumentCategory: query.instrumentCategory,
      });
    }

    if (query.approvalStatus) {
      qb.andWhere('request.approvalStatus = :approvalStatus', {
        approvalStatus: query.approvalStatus,
      });
    }

    if (query.economyArchiveStatus) {
      qb.andWhere('request.economyArchiveStatus = :economyArchiveStatus', {
        economyArchiveStatus: query.economyArchiveStatus,
      });
    }

    if (query.amountType) {
      qb.andWhere('request.amountType = :amountType', {
        amountType: query.amountType,
      });
    }

    if (query.validityType) {
      qb.andWhere('request.validityType = :validityType', {
        validityType: query.validityType,
      });
    }

    if (query.registrationYear !== undefined) {
      qb.andWhere('request.registrationYear = :registrationYear', {
        registrationYear: query.registrationYear,
      });
    }

    if (query.consecutiveNumber !== undefined) {
      qb.andWhere('request.consecutiveNumber = :consecutiveNumber', {
        consecutiveNumber: query.consecutiveNumber,
      });
    }

    const trimmedCurrency = query.currency?.trim().toUpperCase();
    if (trimmedCurrency) {
      qb.andWhere('request.currency = :currency', {
        currency: trimmedCurrency,
      });
    }

    if (query.uebEntryDateFrom) {
      qb.andWhere('request.uebEntryDate >= :uebEntryDateFrom', {
        uebEntryDateFrom: query.uebEntryDateFrom,
      });
    }

    if (query.uebEntryDateTo) {
      qb.andWhere('request.uebEntryDate <= :uebEntryDateTo', {
        uebEntryDateTo: query.uebEntryDateTo,
      });
    }

    if (query.signatureDateFrom) {
      qb.andWhere('request.signatureDate >= :signatureDateFrom', {
        signatureDateFrom: query.signatureDateFrom,
      });
    }

    if (query.signatureDateTo) {
      qb.andWhere('request.signatureDate <= :signatureDateTo', {
        signatureDateTo: query.signatureDateTo,
      });
    }

    if (query.expirationDateFrom) {
      qb.andWhere('request.expirationDate >= :expirationDateFrom', {
        expirationDateFrom: query.expirationDateFrom,
      });
    }

    if (query.expirationDateTo) {
      qb.andWhere('request.expirationDate <= :expirationDateTo', {
        expirationDateTo: query.expirationDateTo,
      });
    }

    if (query.minAmount !== undefined) {
      qb.andWhere('request.amount >= :minAmount', {
        minAmount: query.minAmount,
      });
    }

    if (query.maxAmount !== undefined) {
      qb.andWhere('request.amount <= :maxAmount', {
        maxAmount: query.maxAmount,
      });
    }

    if (query.expiredOnly) {
      const today = new Date().toISOString().slice(0, 10);
      qb.andWhere(
        'request.expirationDate IS NOT NULL AND request.expirationDate < :today AND request.approvalStatus != :cancelledStatus',
        { today, cancelledStatus: RequestStatus.CANCELLED },
      );
    }

    const sortOrder = query.sortOrder ?? SortOrder.DESC;
    if (query.sortBy) {
      qb.orderBy(SORT_COLUMN_MAP[query.sortBy], sortOrder).addOrderBy(
        'request.consecutiveNumber',
        SortOrder.DESC,
      );
    } else {
      qb.orderBy('request.registrationYear', sortOrder).addOrderBy(
        'request.consecutiveNumber',
        sortOrder,
      );
    }

    const [requests, total] = await qb.take(limit).skip(skip).getManyAndCount();
    const enrichedRequests = await this.attachCompanySummary(requests);

    return buildPaginatedResult(enrichedRequests, total, page, limit);
  }

  private async attachCompanySummary(
    requests: ContractRequest[],
  ): Promise<ContractRequestListItem[]> {
    if (requests.length === 0) {
      return [];
    }

    const companies = await this.companyRepo.find({
      select: {
        id: true,
        businessName: true,
        acronym: true,
        taxId: true,
      },
    });

    const byTaxId = new Map<string, ContractRequestCompanySummary>();
    const byName = new Map<string, ContractRequestCompanySummary>();
    const byAcronym = new Map<string, ContractRequestCompanySummary>();

    for (const company of companies) {
      const summary: ContractRequestCompanySummary = {
        id: company.id,
        name: company.businessName,
      };
      if (company.taxId) {
        byTaxId.set(company.taxId.trim().toUpperCase(), summary);
      }
      const nameKey = normalizeCompanyKey(company.businessName);
      if (nameKey && !byName.has(nameKey)) {
        byName.set(nameKey, summary);
      }
      if (company.acronym) {
        const acronymKey = normalizeCompanyKey(company.acronym);
        if (acronymKey && !byAcronym.has(acronymKey)) {
          byAcronym.set(acronymKey, summary);
        }
      }
    }

    return requests.map((request) => {
      const cp = request.counterparty;
      let company: ContractRequestCompanySummary | null = null;

      if (cp) {
        const taxKey = cp.taxOrReeupCode?.trim().toUpperCase();
        const nameKey = cp.officialName ? normalizeCompanyKey(cp.officialName) : '';
        const acronymKey = cp.acronym ? normalizeCompanyKey(cp.acronym) : '';

        company =
          (taxKey ? byTaxId.get(taxKey) : undefined) ??
          (nameKey ? byName.get(nameKey) : undefined) ??
          (acronymKey ? byAcronym.get(acronymKey) : undefined) ??
          null;
      }

      return Object.assign(request, { company });
    });
  }

  async findOne(id: string): Promise<ContractRequest> {
    const request = await this.requestRepo.findOne({
      where: { id },
      relations: {
        counterparty: true,
        contractType: true,
        specializedArea: true,
        parentContract: true,
        derivedInstruments: true,
      },
    });

    if (!request) {
      throw new NotFoundException(`Solicitud con id ${id} no encontrada.`);
    }

    return request;
  }

  async remove(id: string): Promise<void> {
    const request = await this.findOne(id);
    await this.requestRepo.softRemove(request);
  }

  /**
   * Actualiza parcialmente una solicitud validando unicidad de código ECIE
   * (excluyendo a sí misma), reglas de jerarquía padre-hijo y coherencia entre
   * modalidad de valor y monto numérico.
   */
  async update(id: string, dto: UpdateContractRequestDto): Promise<ContractRequest> {
    const request = await this.findOne(id);

    if (dto.ecieInternalCode && dto.ecieInternalCode !== request.ecieInternalCode) {
      const existing = await this.requestRepo.findOne({
        where: { ecieInternalCode: dto.ecieInternalCode },
      });
      if (existing) {
        throw new ConflictException(
          `El código interno ${dto.ecieInternalCode} ya se encuentra registrado.`,
        );
      }
    }

    const instrumentCategory = dto.instrumentCategory ?? request.instrumentCategory;
    const parentContractId = dto.parentContractId ?? request.parentContractId;

    if (
      instrumentCategory !== InstrumentCategory.MASTER_CONTRACT &&
      !parentContractId
    ) {
      throw new BadRequestException(
        'Un Contrato Específico o Suplemento debe estar vinculado a un Contrato Principal (parentContractId).',
      );
    }

    const amountType = dto.amountType ?? request.amountType;
    const amount = dto.amount !== undefined ? dto.amount : request.amount;

    if (amountType !== AmountType.FIXED_AMOUNT && amount != null) {
      throw new BadRequestException(
        'Los contratos de tipo SUMMATION o NO_VALUE_REFERRED no deben tener un monto fijo asignado.',
      );
    }

    this.requestRepo.merge(request, dto);
    return this.requestRepo.save(request);
  }

  /**
   * Calcula la ejecución financiera acumulada de un Contrato Marco sumando
   * todos sus contratos específicos y suplementos aprobados.
   */
  async getMasterContractExecutionSummary(masterContractId: string) {
    const master = await this.requestRepo.findOne({
      where: { id: masterContractId },
      relations: { derivedInstruments: true, counterparty: true },
    });

    if (!master) {
      throw new NotFoundException(`Contrato ${masterContractId} no encontrado.`);
    }

    const executedAmount = master.derivedInstruments.reduce((acc, child) => {
      return acc + (child.amount ?? 0);
    }, 0);

    return {
      masterCode: master.ecieInternalCode,
      counterparty: master.counterparty.officialName,
      amountType: master.amountType,
      derivedCount: master.derivedInstruments.length,
      totalExecutedAmount: Number(executedAmount.toFixed(2)),
      currency: master.currency,
    };
  }

  /**
   * Vincula de forma atómica e idempotente un acuerdo del Comité a una solicitud de contrato.
   */
  async linkResolutionToRequest(
    requestId: string,
    resolutionId: string,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const request = await manager.findOne(ContractRequest, {
        where: { id: requestId },
        relations: { resolutions: true },
      });
      if (!request) {
        throw new NotFoundException(`Solicitud ${requestId} no encontrada.`);
      }

      const alreadyLinked = request.resolutions.some((r) => r.id === resolutionId);
      if (!alreadyLinked) {
        await manager
          .createQueryBuilder()
          .relation(ContractRequest, 'resolutions')
          .of(requestId)
          .add(resolutionId);
      }
    });
  }

  async findAllCounterparties(): Promise<Counterparty[]> {
    return this.counterpartyRepo.find({
      where: { isActive: true },
      order: { officialName: 'ASC' },
    });
  }

  async findAllContractTypes(): Promise<ContractType[]> {
    return this.contractTypeRepo.find({
      where: { isActive: true },
      order: { name: 'ASC' },
    });
  }

  async findAllSpecializedAreas(): Promise<SpecializedArea[]> {
    return this.specializedAreaRepo.find({
      where: { isActive: true },
      order: { name: 'ASC' },
    });
  }
}
