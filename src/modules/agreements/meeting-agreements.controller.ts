import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CommitteeResolution } from '../contracting/entities/committee-resolution.entity.js';
import { UserRole } from '../users/entities/user-role.enum.js';
import { AgreementsService } from './agreements.service.js';
import { BulkCreateAgreementsDto } from './dto/bulk-create-agreements.dto.js';
import { CreateMeetingAgreementDto } from './dto/create-meeting-agreement.dto.js';

@ApiTags('Acuerdos por Reunión')
@ApiBearerAuth()
@Controller('meetings/:meetingId/agreements')
export class MeetingAgreementsController {
  constructor(private readonly agreementsService: AgreementsService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista todos los acuerdos adoptados en una reunión específica',
  })
  findByMeeting(
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
  ): Promise<CommitteeResolution[]> {
    return this.agreementsService.findByMeeting(meetingId);
  }

  @Roles(UserRole.ADMIN, UserRole.GESTOR)
  @Post()
  @ApiOperation({
    summary: 'Agrega un nuevo acuerdo a una reunión específica (relación 1:N)',
  })
  createForMeeting(
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Body() dto: CreateMeetingAgreementDto,
  ): Promise<CommitteeResolution> {
    return this.agreementsService.createForMeeting(meetingId, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.GESTOR)
  @Post('bulk')
  @ApiOperation({
    summary:
      'Registra un lote de acuerdos para una reunión dentro de una sola transacción ACID',
  })
  createBulkForMeeting(
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Body() dto: BulkCreateAgreementsDto,
  ): Promise<CommitteeResolution[]> {
    return this.agreementsService.createBulkForMeeting(meetingId, dto);
  }
}
