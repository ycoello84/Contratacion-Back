import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { MeetingStatus } from '../../agreements/enums/agreement.enums.js';

export class CreateMeetingDto {
  @ApiProperty({
    description: 'Año fiscal de la reunión / acta del Comité de Contratación',
    example: 2026,
  })
  @IsInt()
  @Min(2000)
  year: number;

  @ApiPropertyOptional({
    description:
      'Número consecutivo anual del acta. Si se omite, se calcula automáticamente el siguiente consecutivo del año.',
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  minuteNumber?: number;

  @ApiProperty({
    description: 'Fecha oficial de celebración de la reunión (YYYY-MM-DD)',
    example: '2026-01-05',
  })
  @IsDateString()
  sessionDate: string;

  @ApiPropertyOptional({
    enum: MeetingStatus,
    default: MeetingStatus.IN_SESSION,
    description: 'Estado operativo inicial de la reunión',
  })
  @IsOptional()
  @IsEnum(MeetingStatus)
  status?: MeetingStatus = MeetingStatus.IN_SESSION;

  @ApiPropertyOptional({
    description: 'Resumen del orden del día o notas generales de la reunión',
    example: 'Evaluación de contratos de servicios y obras correspondientes al mes de enero.',
  })
  @IsOptional()
  @IsString()
  agendaSummary?: string;

  @ApiPropertyOptional({
    type: [Number],
    description: 'IDs de los trabajadores (miembros del CC / invitados) asistentes a la reunión',
    example: [1, 2, 3],
  })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  attendeeIds?: number[];

  @ApiPropertyOptional({
    description:
      'Si es true (por defecto), crea automáticamente el primer acuerdo de aprobación del Orden del Día',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  autoCreateAgendaAgreement?: boolean = true;
}
