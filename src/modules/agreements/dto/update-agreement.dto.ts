import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateAgreementDto } from './create-agreement.dto.js';

export class UpdateAgreementDto extends PartialType(
  OmitType(CreateAgreementDto, ['minuteId'] as const),
) {}
