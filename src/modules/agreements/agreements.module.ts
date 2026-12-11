import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommitteeMinute } from '../contracting/entities/committee-minute.entity.js';
import { CommitteeResolution } from '../contracting/entities/committee-resolution.entity.js';
import { ContractRequest } from '../contracting/entities/contract-request.entity.js';
import { Worker } from '../workers/entities/worker.entity.js';
import { AgreementsController } from './agreements.controller.js';
import { AgreementsService } from './agreements.service.js';
import { MeetingAgreementsController } from './meeting-agreements.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CommitteeResolution,
      CommitteeMinute,
      ContractRequest,
      Worker,
    ]),
  ],
  controllers: [AgreementsController, MeetingAgreementsController],
  providers: [AgreementsService],
  exports: [AgreementsService],
})
export class AgreementsModule {}
