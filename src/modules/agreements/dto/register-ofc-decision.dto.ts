import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { OfcDecisionStatus } from '../enums/agreement.enums.js';

export class RegisterOfcDecisionDto {
  @ApiProperty({
    enum: OfcDecisionStatus,
    description: 'Resultado del dictamen de la Oficina Central (OFC / CC Empresa)',
    example: OfcDecisionStatus.APPROVED_OFC,
  })
  @IsEnum(OfcDecisionStatus)
  ofcDecisionStatus: OfcDecisionStatus;

  @ApiPropertyOptional({
    description: 'Número de Acta del CC de la Empresa (OFC)',
    example: 12,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  ofcMinuteNumber?: number;

  @ApiPropertyOptional({
    description: 'Número de Acuerdo de la OFC',
    example: 117,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  ofcResolutionNumber?: number;

  @ApiPropertyOptional({
    description: 'Fecha de aprobación/rechazo por la OFC (YYYY-MM-DD)',
    example: '2026-04-01',
  })
  @IsOptional()
  @IsDateString()
  ofcDecisionDate?: string;

  @ApiPropertyOptional({
    description: 'Observaciones actualizadas tras la respuesta de OFC',
  })
  @IsOptional()
  @IsString()
  remarks?: string;
}
