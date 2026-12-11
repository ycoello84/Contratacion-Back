import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  buildPaginatedResult,
  PaginatedResult,
} from '../../common/dto/pagination.dto.js';
import { CreateCompanyDto } from './dto/create-company.dto.js';
import { FindCompaniesQueryDto } from './dto/find-companies-query.dto.js';
import { UpdateCompanyDto } from './dto/update-company.dto.js';
import { Company } from './entities/company.entity.js';

@Injectable()
export class CompaniesService {
  constructor(
    @InjectRepository(Company)
    private readonly repository: Repository<Company>,
  ) {}

  async create(createCompanyDto: CreateCompanyDto): Promise<Company> {
    const normalizedTaxId = createCompanyDto.taxId.trim().toUpperCase();
    const normalizedBusinessName = createCompanyDto.businessName.trim();

    await this.ensureCompanyDoesNotExist(
      normalizedTaxId,
      normalizedBusinessName,
    );

    if (createCompanyDto.parentCompanyId) {
      await this.ensureParentExists(createCompanyDto.parentCompanyId);
    }

    const company = this.repository.create({
      businessName: normalizedBusinessName,
      taxId: normalizedTaxId,
      acronym: createCompanyDto.acronym?.trim() || null,
      address: createCompanyDto.address?.trim() || null,
      phone: createCompanyDto.phone?.trim() || null,
      contactEmail: createCompanyDto.contactEmail?.trim() || null,
      isUeb: createCompanyDto.isUeb ?? (createCompanyDto.parentCompanyId ? true : false),
      parentCompanyId: createCompanyDto.parentCompanyId ?? null,
    });

    const saved = await this.repository.save(company);
    return this.findOne(saved.id);
  }

  async findAll(
    query: FindCompaniesQueryDto,
  ): Promise<PaginatedResult<Company>> {
    const qb = this.repository
      .createQueryBuilder('company')
      .leftJoinAndSelect('company.parentCompany', 'parentCompany');

    if (query.search) {
      qb.andWhere(
        '(company.businessName LIKE :search OR company.taxId LIKE :search OR company.acronym LIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    if (query.isUeb !== undefined) {
      qb.andWhere('company.isUeb = :isUeb', { isUeb: query.isUeb });
    }

    if (query.parentCompanyId !== undefined) {
      qb.andWhere('company.parentCompanyId = :parentCompanyId', {
        parentCompanyId: query.parentCompanyId,
      });
    }

    const [companies, total] = await qb
      .orderBy('company.createdAt', 'DESC')
      .take(query.limit)
      .skip(query.skip)
      .getManyAndCount();

    return buildPaginatedResult(companies, total, query.page, query.limit);
  }

  async findOne(id: number): Promise<Company> {
    const company = await this.repository.findOne({
      where: { id },
      relations: {
        parentCompany: true,
        subsidiaries: true,
      },
    });

    if (!company) {
      throw new NotFoundException(`Empresa con id ${id} no encontrada.`);
    }

    return company;
  }

  async update(id: number, updateCompanyDto: UpdateCompanyDto): Promise<Company> {
    const company = await this.findOne(id);

    const nextTaxId = updateCompanyDto.taxId
      ? updateCompanyDto.taxId.trim().toUpperCase()
      : company.taxId;
    const nextBusinessName = updateCompanyDto.businessName
      ? updateCompanyDto.businessName.trim()
      : company.businessName;

    if (
      nextTaxId.toLowerCase() !== company.taxId.toLowerCase() ||
      nextBusinessName.toLowerCase() !== company.businessName.toLowerCase()
    ) {
      await this.ensureCompanyDoesNotExist(nextTaxId, nextBusinessName, id);
    }

    if (updateCompanyDto.taxId !== undefined) {
      company.taxId = nextTaxId;
    }

    if (updateCompanyDto.businessName !== undefined) {
      company.businessName = nextBusinessName;
    }

    if (updateCompanyDto.acronym !== undefined) {
      company.acronym = updateCompanyDto.acronym ?? null;
    }

    if (updateCompanyDto.address !== undefined) {
      company.address = updateCompanyDto.address;
    }

    if (updateCompanyDto.phone !== undefined) {
      company.phone = updateCompanyDto.phone;
    }

    if (updateCompanyDto.contactEmail !== undefined) {
      company.contactEmail = updateCompanyDto.contactEmail;
    }

    if (updateCompanyDto.isUeb !== undefined) {
      company.isUeb = updateCompanyDto.isUeb;
    }

    if (updateCompanyDto.parentCompanyId !== undefined) {
      if (updateCompanyDto.parentCompanyId === id) {
        throw new ConflictException('Una empresa no puede ser su propia empresa matriz.');
      }
      if (updateCompanyDto.parentCompanyId !== null) {
        await this.ensureParentExists(updateCompanyDto.parentCompanyId);
      }
      company.parentCompanyId = updateCompanyDto.parentCompanyId;
    }

    await this.repository.save(company);
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    const company = await this.findOne(id);

    const subsidiariesCount = await this.repository.count({
      where: { parentCompanyId: id },
    });
    if (subsidiariesCount > 0) {
      throw new ConflictException(
        `No se puede eliminar la empresa porque tiene ${subsidiariesCount} UEB(s) asociada(s).`,
      );
    }

    await this.repository.remove(company);
  }

  private async ensureParentExists(parentId: number): Promise<void> {
    const parent = await this.repository.findOne({ where: { id: parentId } });
    if (!parent) {
      throw new NotFoundException(`Empresa matriz con id ${parentId} no encontrada.`);
    }
  }

  private async ensureCompanyDoesNotExist(
    taxId: string,
    businessName: string,
    ignoreId?: number,
  ): Promise<void> {
    const existingByTaxId = await this.repository
      .createQueryBuilder('company')
      .where('LOWER(TRIM(company.taxId)) = LOWER(:taxId)', { taxId })
      .getOne();

    if (existingByTaxId && existingByTaxId.id !== ignoreId) {
      throw new ConflictException(
        `Ya existe una empresa registrada con la identificación fiscal "${taxId}".`,
      );
    }

    const existingByName = await this.repository
      .createQueryBuilder('company')
      .where('LOWER(TRIM(company.businessName)) = LOWER(:businessName)', {
        businessName,
      })
      .getOne();

    if (existingByName && existingByName.id !== ignoreId) {
      throw new ConflictException(
        `Ya existe una empresa registrada con la razón social "${businessName}".`,
      );
    }
  }
}
