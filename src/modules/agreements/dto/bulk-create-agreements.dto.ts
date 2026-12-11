import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { CreateMeetingAgreementDto } from './create-meeting-agreement.dto.js';

export class BulkCreateAgreementsDto {
  @ApiProperty({
    type: [CreateMeetingAgreementDto],
    description: 'Lista de acuerdos a registrar en la reunión dentro de una sola transacción',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateMeetingAgreementDto)
  agreements: CreateMeetingAgreementDto[];
}
