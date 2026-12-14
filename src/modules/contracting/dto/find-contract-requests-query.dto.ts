import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  DEFAULT_PAGE,
  MAX_LIMIT,
  PaginationQueryDto,
} from '../../../common/dto/pagination.dto.js';
import {
  AmountType,
  EconomyArchiveStatus,
  InstrumentCategory,
  RequestStatus,
  ValidityType,
} from '../enums/contracting.enums.js';

export const DEFAULT_CONTRACT_REQUESTS_LIMIT = 10;

export enum ContractRequestSortBy {
  REGISTRATION_YEAR = 'registrationYear',
  CONSECUTIVE_NUMBER = 'consecutiveNumber',
  ECIE_INTERNAL_CODE = 'ecieInternalCode',
  UEB_ENTRY_DATE = 'uebEntryDate',
  SIGNATURE_DATE = 'signatureDate',
  EXPIRATION_DATE = 'expirationDate',
  AMOUNT = 'amount',
  CREATED_AT = 'createdAt',
}

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

const parseOptionalBoolean = ({
  obj,
  key,
}: {
  obj: Record<string, unknown>;
  key: string;
}): boolean | undefined => {
  const raw = obj[key];
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return Boolean(raw);
};

export class FindContractRequestsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Número de página (base 1)',
    default: DEFAULT_PAGE,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  override page: number = DEFAULT_PAGE;

  @ApiPropertyOptional({
    description: 'Cantidad máxima de registros por página',
    default: DEFAULT_CONTRACT_REQUESTS_LIMIT,
    minimum: 1,
    maximum: MAX_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  override limit: number = DEFAULT_CONTRACT_REQUESTS_LIMIT;

  @ApiPropertyOptional({
    description:
      'Búsqueda libre en código ECIE, número externo, objeto, contraparte (nombre o siglas), acta UEB u observaciones',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Filtrar por UUID de contraparte' })
  @IsOptional()
  @IsUUID()
  counterpartyId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por UUID de tipo de contrato' })
  @IsOptional()
  @IsUUID()
  contractTypeId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por UUID de área especializada' })
  @IsOptional()
  @IsUUID()
  specializedAreaId?: string;

  @ApiPropertyOptional({
    description: 'Filtrar por UUID del contrato principal (para listar suplementos/específicos)',
  })
  @IsOptional()
  @IsUUID()
  parentContractId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por UUID de Acta del CC de la UEB' })
  @IsOptional()
  @IsUUID()
  uebMinuteId?: string;

  @ApiPropertyOptional({ enum: InstrumentCategory })
  @IsOptional()
  @IsEnum(InstrumentCategory)
  instrumentCategory?: InstrumentCategory;

  @ApiPropertyOptional({ enum: RequestStatus })
  @IsOptional()
  @IsEnum(RequestStatus)
  approvalStatus?: RequestStatus;

  @ApiPropertyOptional({ enum: EconomyArchiveStatus })
  @IsOptional()
  @IsEnum(EconomyArchiveStatus)
  economyArchiveStatus?: EconomyArchiveStatus;

  @ApiPropertyOptional({ enum: AmountType })
  @IsOptional()
  @IsEnum(AmountType)
  amountType?: AmountType;

  @ApiPropertyOptional({ enum: ValidityType })
  @IsOptional()
  @IsEnum(ValidityType)
  validityType?: ValidityType;

  @ApiPropertyOptional({ description: 'Filtrar por año de registro', example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  registrationYear?: number;

  @ApiPropertyOptional({ description: 'Filtrar por número consecutivo anual (No.)', example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  consecutiveNumber?: number;

  @ApiPropertyOptional({ description: 'Filtrar por moneda (Ej: CUP, USD)', example: 'CUP' })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional({ description: 'Fecha de entrada a UEB desde (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  uebEntryDateFrom?: string;

  @ApiPropertyOptional({ description: 'Fecha de entrada a UEB hasta (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  uebEntryDateTo?: string;

  @ApiPropertyOptional({ description: 'Fecha de firma desde (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  signatureDateFrom?: string;

  @ApiPropertyOptional({ description: 'Fecha de firma hasta (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  signatureDateTo?: string;

  @ApiPropertyOptional({ description: 'Fecha de vencimiento desde (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  expirationDateFrom?: string;

  @ApiPropertyOptional({ description: 'Fecha de vencimiento hasta (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  expirationDateTo?: string;

  @ApiPropertyOptional({ description: 'Monto mínimo del contrato', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minAmount?: number;

  @ApiPropertyOptional({ description: 'Monto máximo del contrato', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxAmount?: number;

  @ApiPropertyOptional({
    description: 'Si es true, devuelve solo contratos con fecha de vencimiento anterior a hoy (excluye cancelados)',
  })
  @IsOptional()
  @Transform(parseOptionalBoolean)
  @IsBoolean()
  expiredOnly?: boolean;

  @ApiPropertyOptional({
    enum: ContractRequestSortBy,
    description: 'Campo de ordenamiento (por defecto ordena por año y consecutivo descendente)',
  })
  @IsOptional()
  @IsEnum(ContractRequestSortBy)
  sortBy?: ContractRequestSortBy;

  @ApiPropertyOptional({
    enum: SortOrder,
    default: SortOrder.DESC,
    description: 'Dirección del ordenamiento',
  })
  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder;
}
