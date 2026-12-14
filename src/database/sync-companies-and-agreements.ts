import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource, type EntityManager } from 'typeorm';
import { AppModule } from '../app.module.js';
import {
  MeetingStatus,
  OfcDecisionStatus,
  ResolutionStatus,
  ResolutionType,
} from '../modules/agreements/enums/agreement.enums.js';
import { Company } from '../modules/companies/entities/company.entity.js';
import { CommitteeMinute } from '../modules/contracting/entities/committee-minute.entity.js';
import { CommitteeResolution } from '../modules/contracting/entities/committee-resolution.entity.js';
import { ContractRequest } from '../modules/contracting/entities/contract-request.entity.js';
import { LegalNature } from '../modules/contracting/enums/contracting.enums.js';
import {
  AGREEMENT_COMMENTS_2025,
  AGREEMENTS_2025,
  OFC_APPROVED_AGREEMENT_ROWS_2025,
  OFC_PENDING_AGREEMENT_ROWS_2025,
  OFC_REJECTED_AGREEMENT_ROWS_2025,
} from './cc-sync/agreements-2025.js';
import {
  AGREEMENT_COMMENTS_2026,
  AGREEMENTS_2026,
  OFC_APPROVED_AGREEMENT_ROWS_2026,
  OFC_PENDING_AGREEMENT_ROWS_2026,
  OFC_REJECTED_AGREEMENT_ROWS_2026,
  type RawAgreementRow,
} from './cc-sync/agreements-2026.js';
import { ROWS_2025 } from './cc-sync/data-2025.js';
import { ROWS_2026 } from './cc-sync/data-2026.js';

function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^(la|el|los|las)\s+/i, '')
    .replace(/\bunidad empresarial de base\b/g, 'ueb')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildDeterministicTaxId(
  preferredTaxId: string | null,
  acronym: string | null,
  businessName: string,
  usedTaxIds: Set<string>,
): string {
  const cleanPreferred = preferredTaxId?.trim();
  if (cleanPreferred && !usedTaxIds.has(cleanPreferred.toUpperCase())) {
    usedTaxIds.add(cleanPreferred.toUpperCase());
    return cleanPreferred.slice(0, 64);
  }

  const baseSource = acronym?.trim() || businessName;
  const slug = baseSource
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 52);

  let candidate = `CC-${slug || 'ENTIDAD'}`;
  let suffix = 2;
  while (usedTaxIds.has(candidate.toUpperCase())) {
    candidate = `CC-${slug.slice(0, 48)}-${suffix}`;
    suffix += 1;
  }
  usedTaxIds.add(candidate.toUpperCase());
  return candidate;
}

function classifyResolutionType(description: string): ResolutionType {
  if (/orden del d[ií]a/i.test(description)) {
    return ResolutionType.AGENDA_APPROVAL;
  }
  if (/cancelaci[oó]n/i.test(description)) {
    return ResolutionType.CANCEL_CONTRACT;
  }
  if (/concurren|concuren|concurec/i.test(description)) {
    return ResolutionType.ELEVATE_CONCURRENCE;
  }
  if (/carta de aumento|ele[bv]ar/i.test(description)) {
    return ResolutionType.ELEVATE_TO_COMPANY;
  }
  if (/apro[bv]ar|aprobaci[oó]n|aptobar/i.test(description)) {
    return ResolutionType.APPROVE_CONTRACT;
  }
  return ResolutionType.GENERAL;
}

function parseOfcComment(comment?: string): {
  ofcMinuteNumber: number | null;
  ofcResolutionNumber: number | null;
  ofcDecisionDate: Date | null;
} {
  if (!comment) {
    return { ofcMinuteNumber: null, ofcResolutionNumber: null, ofcDecisionDate: null };
  }
  const actMatch = comment.match(/act(?:a)?\.?\s*[:-]?\s*(\d+)/i);
  const acdMatch = comment.match(/ac(?:d|u|uerdo)?\.?\s*[:-]?\s*(\d+)/i);
  const dateMatch = comment.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);

  let ofcDecisionDate: Date | null = null;
  if (dateMatch) {
    const [, dd, mm, yyyy] = dateMatch;
    ofcDecisionDate = new Date(
      `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`,
    );
  }

  return {
    ofcMinuteNumber: actMatch ? Number(actMatch[1]) : null,
    ofcResolutionNumber: acdMatch ? Number(acdMatch[1]) : null,
    ofcDecisionDate,
  };
}

function extractEcieCode(description: string): string | null {
  const withPrefix = description.match(/ECIE\s+(20\d{2}-\d{2}-\d+(?:-\d+)*)/i);
  if (withPrefix) {
    return `ECIE ${withPrefix[1]}`;
  }
  const bare = description.match(/\b(20\d{2}-20-\d+(?:-\d+)*)\b/);
  if (bare) {
    return `ECIE ${bare[1]}`;
  }
  return null;
}

interface CompaniesSyncStats {
  inserted: number;
  skippedDuplicate: number;
  skippedIncomplete: number;
}

async function syncCompaniesFromRegistry(
  manager: EntityManager,
): Promise<CompaniesSyncStats> {
  const companyRepo = manager.getRepository(Company);
  const requestRepo = manager.getRepository(ContractRequest);

  const existingCompanies = await companyRepo.find();
  const existingNameKeys = new Set<string>(
    existingCompanies.map((c) => normalizeKey(c.businessName)),
  );
  const existingTaxIds = new Set<string>(
    existingCompanies.map((c) => c.taxId.trim().toUpperCase()),
  );

  // Also map existing companies by distinctive keywords to avoid near-duplicate seed entries
  const existingAcronyms = new Set<string>(
    existingCompanies
      .map((c) => (c.acronym ? normalizeKey(c.acronym) : ''))
      .filter(Boolean),
  );

  const requests = await requestRepo.find({
    relations: { counterparty: true },
  });
  const requestByCode = new Map<string, ContractRequest>(
    requests.map((r) => [r.ecieInternalCode.trim().toUpperCase(), r]),
  );

  const allRegistryRows = [...ROWS_2025, ...ROWS_2026];
  const seenInBatch = new Set<string>();

  let inserted = 0;
  let skippedDuplicate = 0;
  let skippedIncomplete = 0;

  for (const row of allRegistryRows) {
    const rawEntity = row[2].trim();
    const rawCode = row[4].trim();
    const rawSubject = row[6].trim();

    if (!rawEntity || !rawCode || !rawSubject) {
      skippedIncomplete += 1;
      continue;
    }

    const req = requestByCode.get(rawCode.toUpperCase());
    const cp = req?.counterparty;

    const businessName = (cp?.officialName ?? rawEntity).trim().slice(0, 200);
    const acronym = cp?.acronym ? cp.acronym.trim().slice(0, 64) : null;
    const isUeb =
      cp?.legalNature === LegalNature.UEB ||
      /\bueb\b|unidad empresarial de base/i.test(businessName);
    const preferredTaxId = cp?.taxOrReeupCode ?? null;

    const key = normalizeKey(businessName);
    if (!key) {
      skippedIncomplete += 1;
      continue;
    }

    if (seenInBatch.has(key)) {
      continue;
    }
    seenInBatch.add(key);

    const isAlreadyInDb =
      existingNameKeys.has(key) ||
      (preferredTaxId != null &&
        existingTaxIds.has(preferredTaxId.trim().toUpperCase())) ||
      (acronym != null && existingAcronyms.has(normalizeKey(acronym)));

    if (isAlreadyInDb) {
      skippedDuplicate += 1;
      continue;
    }

    const taxId = buildDeterministicTaxId(
      preferredTaxId,
      acronym,
      businessName,
      existingTaxIds,
    );

    const company = companyRepo.create({
      taxId,
      businessName,
      acronym,
      isUeb,
      address: null,
      phone: null,
      contactEmail: null,
      parentCompanyId: null,
    });

    await companyRepo.save(company);
    existingNameKeys.add(key);
    if (acronym) {
      existingAcronyms.add(normalizeKey(acronym));
    }
    inserted += 1;
  }

  return { inserted, skippedDuplicate, skippedIncomplete };
}

interface AgreementsSyncStats {
  year: number;
  minutesCreated: number;
  minutesReused: number;
  agreementsInserted: number;
  skippedDuplicate: number;
  skippedIncomplete: number;
  contractLinksCreated: number;
}

async function syncAgreementsForYear(
  manager: EntityManager,
  year: number,
  rows: readonly RawAgreementRow[],
  ofcApprovedRows: Set<number>,
  ofcPendingRows: Set<number>,
  ofcRejectedRows: Set<number>,
  comments: Record<number, string>,
): Promise<AgreementsSyncStats> {
  const minuteRepo = manager.getRepository(CommitteeMinute);
  const resolutionRepo = manager.getRepository(CommitteeResolution);
  const requestRepo = manager.getRepository(ContractRequest);

  const existingMinutes = await minuteRepo.find({ where: { year } });
  const minuteByNumber = new Map<number, CommitteeMinute>(
    existingMinutes.map((m) => [m.minuteNumber, m]),
  );

  const existingResolutions = await resolutionRepo.find({ where: { year } });
  const existingResKeys = new Set<string>(
    existingResolutions
      .filter((r) => r.resolutionNumber !== null)
      .map((r) => `${r.minuteId}:${r.resolutionNumber}`),
  );

  const allRequests = await requestRepo.find({
    relations: { resolutions: true },
  });
  const requestByCode = new Map<string, ContractRequest>(
    allRequests.map((r) => [r.ecieInternalCode.trim().toUpperCase(), r]),
  );

  let minutesCreated = 0;
  let minutesReused = 0;
  let agreementsInserted = 0;
  let skippedDuplicate = 0;
  let skippedIncomplete = 0;
  let contractLinksCreated = 0;

  const reusedMinuteNumbers = new Set<number>();

  for (const row of rows) {
    const [
      excelRow,
      sessionDateStr,
      minuteNumber,
      agendaItem,
      resolutionNumber,
      rawDescription,
      rawResponsible,
      dueDateStr,
      statusStr,
    ] = row;

    const description = rawDescription.trim();
    const responsible = rawResponsible.trim();

    // Regla estricta: no insertar filas con información incompleta
    if (
      !sessionDateStr ||
      !minuteNumber ||
      resolutionNumber === null ||
      !description ||
      !responsible ||
      !dueDateStr ||
      !statusStr
    ) {
      skippedIncomplete += 1;
      continue;
    }

    let minute = minuteByNumber.get(minuteNumber);
    if (!minute) {
      minute = await minuteRepo.save(
        minuteRepo.create({
          year,
          minuteNumber,
          sessionDate: new Date(sessionDateStr),
          status: MeetingStatus.CLOSED,
          agendaSummary: `Sesión ordinaria Acta No. ${minuteNumber} (${year})`,
        }),
      );
      minuteByNumber.set(minuteNumber, minute);
      minutesCreated += 1;
    } else if (!reusedMinuteNumbers.has(minuteNumber)) {
      reusedMinuteNumbers.add(minuteNumber);
      minutesReused += 1;
    }

    const resKey = `${minute.id}:${resolutionNumber}`;
    if (existingResKeys.has(resKey)) {
      skippedDuplicate += 1;
      continue;
    }

    const status =
      statusStr === 'COMPLETED'
        ? ResolutionStatus.FULFILLED
        : statusStr === 'OVERDUE'
          ? ResolutionStatus.UNFULFILLED
          : ResolutionStatus.PENDING;

    const resolutionType = classifyResolutionType(description);

    const ofcDecisionStatus = ofcApprovedRows.has(excelRow)
      ? OfcDecisionStatus.APPROVED_OFC
      : ofcRejectedRows.has(excelRow)
        ? OfcDecisionStatus.REJECTED_OFC
        : ofcPendingRows.has(excelRow)
          ? OfcDecisionStatus.PENDING_OFC
          : OfcDecisionStatus.NOT_APPLICABLE;

    const commentText = comments[excelRow];
    const parsedOfc = parseOfcComment(commentText);
    const dueDate = new Date(dueDateStr);

    const savedResolution = await resolutionRepo.save(
      resolutionRepo.create({
        minuteId: minute.id,
        year,
        agendaItem: agendaItem.trim() || '-',
        resolutionNumber,
        resolutionType,
        description,
        responsible,
        responsibleWorkerId: null,
        dueDate,
        completedDate: status === ResolutionStatus.FULFILLED ? dueDate : null,
        status,
        ofcDecisionStatus,
        ofcMinuteNumber: parsedOfc.ofcMinuteNumber,
        ofcResolutionNumber: parsedOfc.ofcResolutionNumber,
        ofcDecisionDate: parsedOfc.ofcDecisionDate,
        remarks: commentText ?? null,
      }),
    );

    existingResKeys.add(resKey);
    agreementsInserted += 1;

    // Vincular con el contrato si se menciona un código ECIE en el detalle
    const ecieCode = extractEcieCode(description);
    if (ecieCode) {
      const targetRequest = requestByCode.get(ecieCode.toUpperCase());
      if (targetRequest) {
        if (!targetRequest.uebMinuteId) {
          await requestRepo.update(targetRequest.id, { uebMinuteId: minute.id });
          targetRequest.uebMinuteId = minute.id;
        }
        const alreadyLinked = targetRequest.resolutions.some(
          (r) => r.id === savedResolution.id,
        );
        if (!alreadyLinked) {
          await manager
            .createQueryBuilder()
            .relation(ContractRequest, 'resolutions')
            .of(targetRequest.id)
            .add(savedResolution.id);
          targetRequest.resolutions.push(savedResolution);
          contractLinksCreated += 1;
        }
      }
    }
  }

  return {
    year,
    minutesCreated,
    minutesReused,
    agreementsInserted,
    skippedDuplicate,
    skippedIncomplete,
    contractLinksCreated,
  };
}

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const dataSource = app.get(DataSource);

    await dataSource.transaction(async (manager) => {
      const companiesStats = await syncCompaniesFromRegistry(manager);
      const agreements2025Stats = await syncAgreementsForYear(
        manager,
        2025,
        AGREEMENTS_2025,
        OFC_APPROVED_AGREEMENT_ROWS_2025,
        OFC_PENDING_AGREEMENT_ROWS_2025,
        OFC_REJECTED_AGREEMENT_ROWS_2025,
        AGREEMENT_COMMENTS_2025,
      );
      const agreements2026Stats = await syncAgreementsForYear(
        manager,
        2026,
        AGREEMENTS_2026,
        OFC_APPROVED_AGREEMENT_ROWS_2026,
        OFC_PENDING_AGREEMENT_ROWS_2026,
        OFC_REJECTED_AGREEMENT_ROWS_2026,
        AGREEMENT_COMMENTS_2026,
      );

      console.log('=== RESUMEN DE SINCRONIZACIÓN EMPRESAS Y ACUERDOS ===');
      console.log('Empresas (companies):', companiesStats);
      console.log('Acuerdos 2025:', agreements2025Stats);
      console.log('Acuerdos 2026:', agreements2026Stats);
    });
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  console.error('Error sincronizando empresas y acuerdos:', err);
  process.exitCode = 1;
});
