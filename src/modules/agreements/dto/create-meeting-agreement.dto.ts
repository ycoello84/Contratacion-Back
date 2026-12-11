import { OmitType } from '@nestjs/swagger';
import { CreateAgreementDto } from './create-agreement.dto.js';

export class CreateMeetingAgreementDto extends OmitType(CreateAgreementDto, [
  'minuteId',
] as const) {}
