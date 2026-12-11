import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto.js';
import { MeetingStatus } from '../../agreements/enums/agreement.enums.js';

export class FindMeetingsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filtrar por año fiscal', example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  year?: number;

  @ApiPropertyOptional({ description: 'Filtrar por número exacto de acta', example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  minuteNumber?: number;

  @ApiPropertyOptional({ enum: MeetingStatus, description: 'Filtrar por estado de la reunión' })
  @IsOptional()
  @IsEnum(MeetingStatus)
  status?: MeetingStatus;

  @ApiPropertyOptional({ description: 'Fecha inicial de reunión (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional({ description: 'Fecha final de reunión (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional({ description: 'Búsqueda de texto en el resumen del orden del día' })
  @IsOptional()
  @IsString()
  search?: string;
}
