import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { type PaginatedResult } from '../../common/dto/pagination.dto.js';
import { CommitteeMinute } from '../contracting/entities/committee-minute.entity.js';
import { UserRole } from '../users/entities/user-role.enum.js';
import { CreateMeetingDto } from './dto/create-meeting.dto.js';
import { FindMeetingsQueryDto } from './dto/find-meetings-query.dto.js';
import { UpdateMeetingDto } from './dto/update-meeting.dto.js';
import { MeetingsService } from './meetings.service.js';

@ApiTags('Reuniones del Comité de Contratación')
@ApiBearerAuth()
@Controller('meetings')
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Roles(UserRole.ADMIN, UserRole.GESTOR)
  @Post()
  @ApiOperation({
    summary:
      'Crea una reunión (Acta del CC) y opcionalmente su acuerdo inicial de Orden del Día',
  })
  create(@Body() dto: CreateMeetingDto): Promise<CommitteeMinute> {
    return this.meetingsService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Lista paginada de reuniones del Comité de Contratación con sus acuerdos',
  })
  findAll(
    @Query() query: FindMeetingsQueryDto,
  ): Promise<PaginatedResult<CommitteeMinute>> {
    return this.meetingsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Obtiene una reunión específica con sus asistentes y todos sus acuerdos',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<CommitteeMinute> {
    return this.meetingsService.findOne(id);
  }

  @Roles(UserRole.ADMIN, UserRole.GESTOR)
  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza los datos o asistentes de una reunión' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMeetingDto,
  ): Promise<CommitteeMinute> {
    return this.meetingsService.update(id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminación lógica (soft delete) de una reunión' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.meetingsService.remove(id);
  }
}
