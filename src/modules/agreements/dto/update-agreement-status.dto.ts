import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { ResolutionStatus } from '../enums/agreement.enums.js';

export class UpdateAgreementStatusDto {
  @ApiProperty({
    enum: ResolutionStatus,
    description: 'Nuevo estado de cumplimiento del acuerdo',
  })
  @IsEnum(ResolutionStatus)
  status: ResolutionStatus;

  @ApiPropertyOptional({
    description: 'Fecha efectiva de cumplimiento (por defecto hoy si FULFILLED)',
    example: '2026-01-08',
  })
  @IsOptional()
  @IsDateString()
  completedDate?: string;

  @ApiPropertyOptional({
    description: 'Observación de cierre o causa de incumplimiento',
  })
  @IsOptional()
  @IsString()
  remarks?: string;
}
