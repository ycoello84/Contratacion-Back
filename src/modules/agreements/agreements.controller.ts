import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { type PaginatedResult } from '../../common/dto/pagination.dto.js';
import { CommitteeResolution } from '../contracting/entities/committee-resolution.entity.js';
import { UserRole } from '../users/entities/user-role.enum.js';
import {
  type AgreementComplianceSummary,
  AgreementsService,
} from './agreements.service.js';
import { CreateAgreementDto } from './dto/create-agreement.dto.js';
import { FindAgreementsQueryDto } from './dto/find-agreements-query.dto.js';
import { RegisterOfcDecisionDto } from './dto/register-ofc-decision.dto.js';
import { UpdateAgreementStatusDto } from './dto/update-agreement-status.dto.js';
import { UpdateAgreementDto } from './dto/update-agreement.dto.js';

@ApiTags('Acuerdos del Comité de Contratación')
@ApiBearerAuth()
@Controller('agreements')
export class AgreementsController {
  constructor(private readonly agreementsService: AgreementsService) {}

  @Roles(UserRole.ADMIN, UserRole.GESTOR)
  @Post()
  @ApiOperation({
    summary: 'Registra un nuevo acuerdo vinculado a una reunión (Acta del CC)',
  })
  create(@Body() dto: CreateAgreementDto): Promise<CommitteeResolution> {
    return this.agreementsService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary:
      'Consulta paginada y filtrable del Libro de Acuerdos del Comité de Contratación',
  })
  findAll(
    @Query() query: FindAgreementsQueryDto,
  ): Promise<PaginatedResult<CommitteeResolution>> {
    return this.agreementsService.findAll(query);
  }

  @Get('summary')
  @ApiOperation({
    summary:
      'Obtiene KPIs de cumplimiento anual de acuerdos (total, cumplidos, vencidos, pendientes OFC)',
  })
  @ApiQuery({
    name: 'year',
    required: false,
    type: Number,
    example: 2026,
  })
  getComplianceSummary(
    @Query('year', new ParseIntPipe({ optional: true })) year?: number,
  ): Promise<AgreementComplianceSummary> {
    return this.agreementsService.getComplianceSummary(
      year ?? new Date().getUTCFullYear(),
    );
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Obtiene un acuerdo específico con su reunión origen, responsable y contratos asociados',
  })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CommitteeResolution> {
    return this.agreementsService.findOne(id);
  }

  @Roles(UserRole.ADMIN, UserRole.GESTOR)
  @Patch(':id')
  @ApiOperation({
    summary: 'Actualiza los campos descriptivos, plazos, responsable o contratos de un acuerdo',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAgreementDto,
  ): Promise<CommitteeResolution> {
    return this.agreementsService.update(id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.GESTOR)
  @Patch(':id/status')
  @ApiOperation({
    summary:
      'Actualiza el estado de cumplimiento (FULFILLED, UNFULFILLED, PENDING, DRAFT)',
  })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAgreementStatusDto,
  ): Promise<CommitteeResolution> {
    return this.agreementsService.updateStatus(id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.GESTOR)
  @Patch(':id/ofc-decision')
  @ApiOperation({
    summary:
      'Registra el dictamen de retorno de la Oficina Central (OFC / CC Empresa) y sincroniza contratos',
  })
  registerOfcDecision(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegisterOfcDecisionDto,
  ): Promise<CommitteeResolution> {
    return this.agreementsService.registerOfcDecision(id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminación lógica (soft delete) de un acuerdo' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.agreementsService.remove(id);
  }
}
