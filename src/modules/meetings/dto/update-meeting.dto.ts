import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateMeetingDto } from './create-meeting.dto.js';

export class UpdateMeetingDto extends PartialType(
  OmitType(CreateMeetingDto, ['autoCreateAgendaAgreement'] as const),
) {}
