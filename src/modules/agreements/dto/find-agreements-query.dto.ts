import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto.js';
import {
  OfcDecisionStatus,
  ResolutionStatus,
  ResolutionType,
} from '../enums/agreement.enums.js';

export class FindAgreementsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filtrar por UUID de reunión (Acta)' })
  @IsOptional()
  @IsUUID()
  minuteId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por año fiscal', example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  year?: number;

  @ApiPropertyOptional({ description: 'Filtrar por número de Acta (Ej: 10)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  minuteNumber?: number;

  @ApiPropertyOptional({ description: 'Filtrar por número exacto de Acuerdo' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  resolutionNumber?: number;

  @ApiPropertyOptional({ enum: ResolutionStatus })
  @IsOptional()
  @IsEnum(ResolutionStatus)
  status?: ResolutionStatus;

  @ApiPropertyOptional({ enum: ResolutionType })
  @IsOptional()
  @IsEnum(ResolutionType)
  resolutionType?: ResolutionType;

  @ApiPropertyOptional({ enum: OfcDecisionStatus })
  @IsOptional()
  @IsEnum(OfcDecisionStatus)
  ofcDecisionStatus?: OfcDecisionStatus;

  @ApiPropertyOptional({ description: 'Filtrar por contrato vinculado (UUID)' })
  @IsOptional()
  @IsUUID()
  contractRequestId?: string;

  @ApiPropertyOptional({
    description: 'Filtrar únicamente acuerdos vencidos pendientes de cumplir',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  overdueOnly?: boolean;

  @ApiPropertyOptional({ description: 'Rango inicial de Fecha Cmpto (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dueDateFrom?: string;

  @ApiPropertyOptional({ description: 'Rango final de Fecha Cmpto (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dueDateTo?: string;

  @ApiPropertyOptional({
    description:
      'Búsqueda libre en detalle, observaciones o código ECIE (Ej: "ECIE 2026-20-01", "OFC")',
  })
  @IsOptional()
  @IsString()
  search?: string;
}
