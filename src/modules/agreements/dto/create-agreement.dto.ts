import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import {
  OfcDecisionStatus,
  ResolutionStatus,
  ResolutionType,
} from '../enums/agreement.enums.js';

export class CreateAgreementDto {
  @ApiProperty({
    description: 'UUID de la reunión (Acta del CC) donde se adopta el acuerdo',
    example: 'b6c2c3f0-9a14-4d30-8a7e-123456789abc',
  })
  @IsUUID()
  minuteId: string;

  @ApiPropertyOptional({
    description:
      'Número consecutivo anual del acuerdo. Si se omite y el estado no es DRAFT, el sistema calcula automáticamente el siguiente consecutivo del año.',
    example: 173,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  resolutionNumber?: number;

  @ApiPropertyOptional({
    description: 'Punto del Orden del Día',
    default: '-',
    maxLength: 30,
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  agendaItem?: string = '-';

  @ApiPropertyOptional({
    enum: ResolutionType,
    default: ResolutionType.GENERAL,
    description: 'Categoría funcional del acuerdo',
  })
  @IsOptional()
  @IsEnum(ResolutionType)
  resolutionType?: ResolutionType = ResolutionType.GENERAL;

  @ApiProperty({
    description: 'Redacción íntegra del acuerdo adoptado (Columna Detalle)',
    example:
      'Elevar a la empresa el contrato ECIE 2026-20-01 de prestación de servicio con GEYSEL.',
  })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional({
    description: 'Responsable colectivo o cargo designado',
    default: 'Miembros del CC',
    maxLength: 150,
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  responsible?: string = 'Miembros del CC';

  @ApiPropertyOptional({
    description: 'ID numérico del trabajador miembro del CC asignado como responsable directo',
    example: 3,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  responsibleWorkerId?: number;

  @ApiPropertyOptional({
    description: 'Fecha compromiso de cumplimiento (YYYY-MM-DD)',
    example: '2026-01-08',
  })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({
    enum: ResolutionStatus,
    default: ResolutionStatus.PENDING,
  })
  @IsOptional()
  @IsEnum(ResolutionStatus)
  status?: ResolutionStatus = ResolutionStatus.PENDING;

  @ApiPropertyOptional({
    enum: OfcDecisionStatus,
    description:
      'Estado de seguimiento ante la OFC (se infiere automáticamente si es ELEVATE_*)',
  })
  @IsOptional()
  @IsEnum(OfcDecisionStatus)
  ofcDecisionStatus?: OfcDecisionStatus;

  @ApiPropertyOptional({
    description: 'Observaciones de control documental (Ej: "Falta certifico firmado OFC")',
  })
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Lista de UUIDs de solicitudes de contrato vinculadas a este acuerdo',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  contractRequestIds?: string[];
}
