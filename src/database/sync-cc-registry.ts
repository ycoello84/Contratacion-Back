import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource, type EntityManager } from 'typeorm';
import { AppModule } from '../app.module.js';
import { ContractRequest } from '../modules/contracting/entities/contract-request.entity.js';
import { ContractType } from '../modules/contracting/entities/contract-type.entity.js';
import { Counterparty } from '../modules/contracting/entities/counterparty.entity.js';
import { SpecializedArea } from '../modules/contracting/entities/specialized-area.entity.js';
import {
  AmountType,
  EconomyArchiveStatus,
  InstrumentCategory,
  LegalNature,
  RequestStatus,
  ValidityType,
} from '../modules/contracting/enums/contracting.enums.js';
import {
  APPROVED_COMPANY_ROWS_2025,
  ARCHIVED_GREY_ROWS_2025,
  CANCELLED_ROWS_2025,
  OFC_COMMENTS_2025,
  PENDING_COMPANY_ROWS_2025,
  REJECTED_COMPANY_ROWS_2025,
  ROWS_2025,
} from './cc-sync/data-2025.js';
import {
  APPROVED_COMPANY_ROWS_2026,
  ARCHIVED_GREY_ROWS_2026,
  CANCELLED_ROWS_2026,
  OFC_COMMENTS_2026,
  PENDING_COMPANY_ROWS_2026,
  REJECTED_COMPANY_ROWS_2026,
  ROWS_2026,
  type RawRegistryRow,
} from './cc-sync/data-2026.js';

interface CanonicalCounterparty {
  match: RegExp;
  officialName: string;
  acronym: string;
  legalNature: LegalNature;
  parentAgency?: string | null;
  taxOrReeupCode?: string | null;
}

const EXTRA_AREAS = [
  { code: 'CLIENTE_3', name: 'Cliente No.3' },
  { code: 'CLIENTE_4', name: 'Cliente No.4' },
  { code: 'CLIENTE_6', name: 'Cliente No.6' },
  { code: 'CLIENTE_7', name: 'Cliente No.7' },
  { code: 'CLIENTE_10', name: 'Cliente No.10' },
  { code: 'CLIENTE_12', name: 'Cliente No.12' },
];

const CANONICAL_COUNTERPARTIES: CanonicalCounterparty[] = [
  // Existentes (reutiliza exactos por acronym/officialName)
  { match: /geysel/i, officialName: 'Empresa de Grupos Electrógenos y Servicios Eléctricos', acronym: 'GEYSEL', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'UNE / MINEM' },
  { match: /ram[oó]n de antilla|ecot/i, officialName: 'Empresa Constructora de Obras para el Turismo Ramón de Antilla', acronym: 'ECOT Ramón de Antilla', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINTUR' },
  { match: /sepsa.*holgu[ií]n/i, officialName: 'Servicios Especializados de Protección S.A., UEB SEPSA Holguín', acronym: 'SEPSA Holguín', legalNature: LegalNature.SME_LLC, parentAgency: 'MININT' },
  { match: /sepsa.*granma/i, officialName: 'Servicios Especializados de Protección S.A. (SEPSA) Granma', acronym: 'SEPSA Granma', legalNature: LegalNature.SME_LLC, parentAgency: 'MININT' },
  { match: /apci\s+moa/i, officialName: 'Empresa Agencia de Protección Contra Incendios APCI Moa', acronym: 'APCI Moa', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MININT' },
  { match: /apci\s+oriente\s+norte/i, officialName: 'Empresa Agencia de Protección Contra Incendios, UEB APCI Oriente Norte', acronym: 'APCI Oriente Norte', legalNature: LegalNature.UEB, parentAgency: 'MININT' },
  { match: /\bati\b.*santiago/i, officialName: 'Empresa de Tecnología de la Información y Automática, UEB ATI Santiago', acronym: 'ATI Santiago', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'UNE / MINEM' },
  { match: /carlos marx/i, officialName: 'Cooperativa de Producción Agropecuaria Carlos Marx', acronym: 'CPA Carlos Marx', legalNature: LegalNature.COOPERATIVE, parentAgency: 'ANAP' },
  { match: /islazul.*las tunas/i, officialName: 'Grupo Empresarial Hotelero Islazul S.A., UEB Sucursal Islazul Las Tunas', acronym: 'Islazul Las Tunas', legalNature: LegalNature.UEB, parentAgency: 'MINTUR' },
  { match: /islazul/i, officialName: 'Grupo Empresarial Hotelero Islazul S.A.', acronym: 'Islazul S.A.', legalNature: LegalNature.SME_LLC, parentAgency: 'MINTUR' },
  { match: /semillas/i, officialName: 'Empresa Productora y Comercializadora de Semillas, UEB Semillas Holguín', acronym: 'UEB Semillas Holguín', legalNature: LegalNature.UEB, parentAgency: 'MINAG' },
  { match: /recuperaci[oó]n y ventas/i, officialName: 'Unidad Empresarial de Base de Recuperación y Ventas Holguín', acronym: 'UEB Recuperación Holguín', legalNature: LegalNature.UEB, parentAgency: 'MINDUS' },
  { match: /rubisel almarales/i, officialName: 'Rubisel Almarales Hernández', acronym: 'TCP Rubisel Almarales', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /joel ignacio/i, officialName: 'Joel Ignacio Garcés Prieto', acronym: 'TCP Joel Ignacio Garcés', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /erta/i, officialName: 'Empresa de Revisión Técnica Automotor, UEB ERTA Oriente', acronym: 'UEB ERTA Oriente', legalNature: LegalNature.UEB, parentAgency: 'MITRANS' },
  { match: /gases\s+holgu[ií]n/i, officialName: 'Empresa Nacional de Gases Industriales, UEB Gases Holguín', acronym: 'UEB Gases Holguín', legalNature: LegalNature.UEB, parentAgency: 'MINDUS' },
  { match: /gases\s+las\s+tunas/i, officialName: 'Empresa Nacional de Gases Industriales, UEB Gases Las Tunas', acronym: 'UEB Gases Las Tunas', legalNature: LegalNature.UEB, parentAgency: 'MINDUS' },
  { match: /gases\s+santiago/i, officialName: 'Empresa Nacional de Gases Industriales, UEB Gases Santiago de Cuba', acronym: 'UEB Gases Santiago', legalNature: LegalNature.UEB, parentAgency: 'MINDUS' },
  { match: /cemento.*holgu[ií]n/i, officialName: 'Empresa Comercial del Cemento, UEB Holguín', acronym: 'UEB Cemento Holguín', legalNature: LegalNature.UEB, parentAgency: 'MICONS' },
  { match: /cemento.*granma/i, officialName: 'Empresa Comercial del Cemento, UEB Granma (ECOCEN)', acronym: 'UEB Cemento Granma', legalNature: LegalNature.UEB, parentAgency: 'MICONS' },
  { match: /combell/i, officialName: 'Empresa de Calzado COMBELL, UEB Calzado Jesús Argüelles Hidalgo', acronym: 'UEB Calzado COMBELL', legalNature: LegalNature.UEB, parentAgency: 'MINDUS' },
  { match: /taxi.*holgu[ií]n/i, officialName: 'Empresa Taxi-Cuba, UEB Taxi Holguín', acronym: 'UEB Taxi Holguín', legalNature: LegalNature.UEB, parentAgency: 'MITRANS' },
  { match: /taxi.*guant[aá]namo/i, officialName: 'Empresa Taxis-Cuba, Agencia de Taxi Guantánamo', acronym: 'UEB Taxi Guantánamo', legalNature: LegalNature.UEB, parentAgency: 'MITRANS' },
  { match: /taxi.*granma/i, officialName: 'Empresa Taxis-Cuba, UEB Agencia de Taxi Granma', acronym: 'UEB Taxi Granma', legalNature: LegalNature.UEB, parentAgency: 'MITRANS' },
  { match: /taxi.*las\s+tunas/i, officialName: 'Empresa Taxis-Cuba, Agencia de Taxis Las Tunas', acronym: 'UEB Taxi Las Tunas', legalNature: LegalNature.UEB, parentAgency: 'MITRANS' },
  { match: /inel.*habana/i, officialName: 'Empresa de Ingeniería y Proyectos de la Electricidad (INEL) La Habana', acronym: 'INEL La Habana', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'UNE / MINEM' },
  { match: /inel.*holgu[ií]n|inel.*filial/i, officialName: 'Empresa de Ingeniería y Proyectos de la Electricidad (INEL), UEB Filial Holguín', acronym: 'INEL Filial Holguín', legalNature: LegalNature.UEB, parentAgency: 'UNE / MINEM' },
  { match: /\binel\b/i, officialName: 'Empresa de Ingeniería y Proyectos de la Electricidad', acronym: 'INEL', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'UNE / MINEM' },
  { match: /universidad de holgu[ií]n/i, officialName: 'Sociedad de Interfaz de Ciencia y Tecnología de la Universidad de Holguín S.A.', acronym: 'EICT UHo S.A.', legalNature: LegalNature.SME_LLC, parentAgency: 'MES' },
  { match: /tramos/i, officialName: 'Empresa de Educación Vial y Conducción TRAMOS', acronym: 'TRAMOS', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MITRANS' },
  { match: /adel calder[oó]n/i, officialName: 'Cooperativa de Créditos y Servicios Adel Calderón Fonseca', acronym: 'CCS Adel Calderón Fonseca', legalNature: LegalNature.COOPERATIVE, parentAgency: 'ANAP' },
  { match: /ra[uú]l\s+re[mn]ides/i, officialName: 'Raúl Remides Castro Azahares', acronym: 'TCP Raúl Remides Castro', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /megamelius/i, officialName: 'Sociedad Mercantil MEGAMELIUS S.R.L.', acronym: 'MEGAMELIUS S.R.L.', legalNature: LegalNature.SME_LLC },
  { match: /ernesto luis/i, officialName: 'Ernesto Luis Martínez Serrano', acronym: 'TCP Ernesto Luis Martínez', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /expoholgu[ií]n/i, officialName: 'Empresa Recinto de Exposiciones de Holguín, EXPOHOLGUÍN', acronym: 'EXPOHOLGUÍN', legalNature: LegalNature.STATE_ENTERPRISE },
  { match: /acopio holgu[ií]n/i, officialName: 'Empresa de Acopio Holguín', acronym: 'Acopio Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINAG' },
  { match: /sepro/i, officialName: 'Empresa de Seguridad y Protección del Consejo de la Administración Provincial del Poder Popular de Holguín (SEPRO)', acronym: 'SEPRO Holguín', legalNature: LegalNature.STATE_ENTERPRISE },
  { match: /rosell cruz/i, officialName: 'Cooperativa de Créditos y Servicios Rosell Cruz', acronym: 'CCS Rosell Cruz', legalNature: LegalNature.COOPERATIVE, parentAgency: 'ANAP' },
  { match: /consultores asociados|conas/i, officialName: 'Sociedad Mercantil Consultores Asociados S.A. (CONAS)', acronym: 'CONAS S.A.', legalNature: LegalNature.SME_LLC },
  { match: /eisa holgu[ií]n/i, officialName: 'Empresa Filial EISA Holguín Capitán Alberto Fernández Montes de Oca', acronym: 'EISA Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINDUS' },
  { match: /geocuba/i, officialName: 'Empresa Geocuba Oriente Norte, Geocuba Gráfica Holguín', acronym: 'Geocuba Gráfica Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINFAR' },
  { match: /jos[eé] luis leyva/i, officialName: 'José Luis Leyva Valdés', acronym: 'TCP José Luis Leyva', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /antonio barrera/i, officialName: 'Cooperativa de Créditos y Servicios Antonio Barrera Labrada', acronym: 'CCS Antonio Barrera Labrada', legalNature: LegalNature.COOPERATIVE, parentAgency: 'ANAP' },
  { match: /alumbrado y soterrado/i, officialName: 'Empresa Eléctrica Santiago de Cuba, UEB Alumbrado y Soterrado', acronym: 'UEB Alumbrado y Soterrado Stgo', legalNature: LegalNature.UEB, parentAgency: 'UNE / MINEM' },
  { match: /caudal/i, officialName: 'Empresa Nacional de Perforación y Construcciones (CAUDAL)', acronym: 'CAUDAL', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'INRH' },
  { match: /cespanec/i, officialName: 'Centro de Estudios de Superación Posgraduada de la Asociación Nacional de Economistas y Contadores de Cuba (CESPANEC)', acronym: 'CESPANEC', legalNature: LegalNature.OTHER, parentAgency: 'ANEC' },
  { match: /industrias locales varias de holgu[ií]n/i, officialName: 'Empresa Provincial de Industrias Locales Varias de Holguín', acronym: 'EPILV Holguín', legalNature: LegalNature.STATE_ENTERPRISE },
  { match: /industrias locales camag[uü]ey/i, officialName: 'Empresa Provincial Industrias Locales Camagüey', acronym: 'EPIL Camagüey', legalNature: LegalNature.STATE_ENTERPRISE },
  { match: /copextel/i, officialName: 'Sociedad Mercantil Filial COPEXTEL Holguín S.A.', acronym: 'COPEXTEL Holguín S.A.', legalNature: LegalNature.SME_LLC, parentAgency: 'MINDUS' },
  { match: /bebidas y refrescos/i, officialName: 'Empresa de Bebidas y Refrescos Holguín', acronym: 'EMBER Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINAL' },
  { match: /gaslor/i, officialName: 'Empresa de Gas Licuado Oriente, UEB Gas Licuado de Holguín (GASLOR)', acronym: 'GASLOR Holguín', legalNature: LegalNature.UEB, parentAgency: 'CUPET / MINEM' },
  { match: /acueducto/i, officialName: 'Empresa de Acueducto y Alcantarillado Holguín, UEB Holguín', acronym: 'UEB Acueducto Holguín', legalNature: LegalNature.UEB, parentAgency: 'INRH' },
  { match: /pedro luper[oó]n/i, officialName: 'Pedro Luperón Silot', acronym: 'TCP Pedro Luperón Silot', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /numa/i, officialName: 'Empresa Provincial Productora y Distribuidora de Alimentos de Holguín, UEB NUMA', acronym: 'UEB NUMA Holguín', legalNature: LegalNature.UEB, parentAgency: 'MINAL' },
  { match: /mayorista de productos alimenticios/i, officialName: 'Empresa Mayorista de Productos Alimenticios y Otros Bienes de Consumo de Holguín', acronym: 'EMPA Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINCIN' },
  { match: /productos universales/i, officialName: 'Empresa Comercializadora y de Servicios de Productos Universales de Holguín', acronym: 'Productos Universales Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINCIN' },
  { match: /acimut|arquitectura\s+no\.?\s*19/i, officialName: 'Empresa Constructora de Obras de Arquitectura No. 19 (ACIMUT)', acronym: 'ACIMUT', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MICONS' },
  { match: /joan sagar/i, officialName: 'Sociedad Unipersonal de Responsabilidad Limitada JOAN SAGAR S.U.R.L.', acronym: 'JOAN SAGAR S.U.R.L.', legalNature: LegalNature.SME_LLC },
  { match: /armacar/i, officialName: 'Sociedad Unipersonal de Responsabilidad Limitada ARMACAR S.U.R.L.', acronym: 'ARMACAR S.U.R.L.', legalNature: LegalNature.SME_LLC },
  { match: /pedro enrique espinosa/i, officialName: 'Pedro Enrique Espinosa Matos', acronym: 'TCP Pedro Enrique Espinosa', legalNature: LegalNature.SELF_EMPLOYED, taxOrReeupCode: '89072842465' },
  { match: /h[eé]ctor segundo/i, officialName: 'Héctor Segundo Pérez Riverón', acronym: 'TCP Héctor Segundo Pérez', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /intermar/i, officialName: 'Agencia Internacional de Inspección y Ajustes de Averías INTERMAR S.A.', acronym: 'INTERMAR S.A.', legalNature: LegalNature.SME_LLC, parentAgency: 'MFP' },
  { match: /cubiza/i, officialName: 'Empresa Central de Equipos CUBIZA, UEB Holguín', acronym: 'UEB CUBIZA Holguín', legalNature: LegalNature.UEB, parentAgency: 'MICONS' },
  { match: /magnus/i, officialName: 'Sociedad de Responsabilidad Limitada MPM M MAGNUS SOLUCIONES S.R.L.', acronym: 'MPM M MAGNUS S.R.L.', legalNature: LegalNature.SME_LLC },
  { match: /movitel/i, officialName: 'Empresa Estatal Cubana MOVITEL', acronym: 'MOVITEL', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINCOM' },
  // Nuevas de 2026 (No. 107-109)
  { match: /walter pe[ñn]a/i, officialName: 'Walter Peña Soublet', acronym: 'TCP Walter Peña Soublet', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /fondo cubano de bienes culturales|fcbc/i, officialName: 'Empresa Fondo Cubano de Bienes Culturales (FCBC)', acronym: 'FCBC', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINCULT' },
  { match: /ferremec/i, officialName: 'Sociedad Mercantil de Responsabilidad Limitada SOLUCION TOTAL FERREMEC S.R.L.', acronym: 'FERREMEC S.R.L.', legalNature: LegalNature.SME_LLC },
  // Nuevas de 2025
  { match: /m[eé]dano/i, officialName: 'Empresa de Materiales de Construcción de Holguín (Médano)', acronym: 'Médano Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MICONS' },
  { match: /escambray/i, officialName: 'Empresa Comercializadora Escambray Holguín', acronym: 'Escambray Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MICONS' },
  { match: /rodrigo ram[ií]rez/i, officialName: 'Cooperativa de Créditos y Servicios Rodrigo Ramírez Fernández', acronym: 'CCS Rodrigo Ramírez', legalNature: LegalNature.COOPERATIVE, parentAgency: 'ANAP' },
  { match: /26 de julio/i, officialName: 'Cooperativa de Producción Agropecuaria 26 de Julio, Holguín', acronym: 'CPA 26 de Julio', legalNature: LegalNature.COOPERATIVE, parentAgency: 'ANAP' },
  { match: /oficina territorial de normalizaci[oó]n/i, officialName: 'Oficina Territorial de Normalización de Holguín', acronym: 'OTN Holguín', legalNature: LegalNature.OTHER, parentAgency: 'CITMA' },
  { match: /danys daniel/i, officialName: 'Danys Daniel Reyes Carbonell', acronym: 'TCP Danys Daniel Reyes', legalNature: LegalNature.SELF_EMPLOYED, taxOrReeupCode: '94021745443' },
  { match: /granos gibara/i, officialName: 'Empresa Agroindustrial de Granos Gibara', acronym: 'EAIG Gibara', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINAG' },
  { match: /el patio/i, officialName: 'Empresa Municipal de Comercio y la Gastronomía de Moa, UEB El Patio', acronym: 'UEB El Patio Moa', legalNature: LegalNature.UEB, parentAgency: 'MINCIN' },
  { match: /tierra roja/i, officialName: 'Empresa Municipal de Comercio y la Gastronomía de Moa, UEB Tierra Roja', acronym: 'UEB Tierra Roja Moa', legalNature: LegalNature.UEB, parentAgency: 'MINCIN' },
  { match: /grupos electr[oó]genos.*granma/i, officialName: 'Empresa de Servicios a Grupos Electrógenos, UEB Granma', acronym: 'GEYSEL Granma', legalNature: LegalNature.UEB, parentAgency: 'UNE / MINEM' },
  { match: /transcupet/i, officialName: 'Empresa de Transportación de Combustible TRANSCUPET, UEB Transportación Holguín', acronym: 'TRANSCUPET Holguín', legalNature: LegalNature.UEB, parentAgency: 'CUPET / MINEM' },
  { match: /combustibles?.*granma|dtcc\s+granma/i, officialName: 'Empresa Comercializadora de Combustibles, UEB DTCC Granma (CUPET)', acronym: 'CUPET Granma', legalNature: LegalNature.UEB, parentAgency: 'CUPET / MINEM' },
  { match: /combustibles?.*holgu[ií]n|dtcc\s+holgu[ií]n|\bcupet\b/i, officialName: 'Empresa Comercializadora de Combustibles, UEB DTCC Holguín (CUPET)', acronym: 'CUPET Holguín', legalNature: LegalNature.UEB, parentAgency: 'CUPET / MINEM' },
  { match: /meca-v/i, officialName: 'Sociedad Mercantil MECA-V S.U.R.L.', acronym: 'MECA-V S.U.R.L.', legalNature: LegalNature.SME_LLC },
  { match: /castor|ingenier[ií]a no\.?\s*16/i, officialName: 'Empresa Constructora de Obras de Ingeniería No. 16 (CASTOR)', acronym: 'CASTOR', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MICONS' },
  { match: /empi-far/i, officialName: 'Empresa Militar de Proyectos e Investigaciones FAR, UBPI Holguín (EMPI-FAR)', acronym: 'EMPI-FAR Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINFAR' },
  { match: /mec[aá]nica del n[ií]quel|gustavo mach[ií]n/i, officialName: 'Empresa Mecánica del Níquel Gustavo Machín Hoed de Beche', acronym: 'EMN Moa', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINEM' },
  { match: /comunicadores sociales|accs/i, officialName: 'Asociación Cubana de Comunicadores Sociales (ACCS)', acronym: 'ACCS', legalNature: LegalNature.OTHER },
  { match: /invescons/i, officialName: 'Empresa Nacional de Investigaciones Aplicadas, Filial Holguín (INVESCONS)', acronym: 'INVESCONS Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MICONS' },
  { match: /ordenamiento territorial.*granma/i, officialName: 'Delegación Provincial de Ordenamiento Territorial y Urbanismo de Granma', acronym: 'DPOTU Granma', legalNature: LegalNature.OTHER, parentAgency: 'INOTU' },
  { match: /ordenamiento territorial.*holgu[ií]n/i, officialName: 'Delegación de Ordenamiento Territorial y Urbanismo Holguín', acronym: 'DOTU Holguín', legalNature: LegalNature.OTHER, parentAgency: 'INOTU' },
  { match: /ordenamiento territorial.*cueto/i, officialName: 'Delegación de Ordenamiento Territorial y Urbanismo Cueto', acronym: 'DOTU Cueto', legalNature: LegalNature.OTHER, parentAgency: 'INOTU' },
  { match: /ordenamiento territorial.*las tunas/i, officialName: 'Dirección Municipal de Ordenamiento Territorial y Urbanismo Las Tunas', acronym: 'DMOTU Las Tunas', legalNature: LegalNature.OTHER, parentAgency: 'INOTU' },
  { match: /ordenamiento territorial.*mayar[ií]/i, officialName: 'Delegación de Ordenamiento Territorial y Urbanismo Mayarí', acronym: 'DOTU Mayarí', legalNature: LegalNature.OTHER, parentAgency: 'INOTU' },
  { match: /emiat/i, officialName: 'Empresa Militar Industrial de Aseguramiento Técnico No. 1 (EMIAT No. 1)', acronym: 'EMIAT No. 1', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINFAR' },
  { match: /somec/i, officialName: 'Empresa de Soluciones Mecánicas de la Construcción (SOMEC)', acronym: 'SOMEC', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MICONS' },
  { match: /ingenier[ií]a y dise[ñn]o de granma/i, officialName: 'Empresa de Servicios de Ingeniería y Diseño de Granma (CREARQ)', acronym: 'CREARQ Granma', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MICONS' },
  { match: /egrem/i, officialName: 'Empresa de Grabaciones y Ediciones Musicales (EGREM)', acronym: 'EGREM', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINCULT' },
  { match: /raudal|proyectos hidr[aá]ulicos/i, officialName: 'Empresa de Investigaciones y Proyectos Hidráulicos de Holguín, UEB Geotecnia (Raudal)', acronym: 'Raudal Holguín', legalNature: LegalNature.UEB, parentAgency: 'INRH' },
  { match: /faustino oramas/i, officialName: 'Empresa Provincial Comercializadora de la Música y los Espectáculos Faustino Oramas Osorio', acronym: 'EPCM Faustino Oramas', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINCULT' },
  { match: /servicios a la salud/i, officialName: 'Empresa Provincial de Servicios a la Salud de Holguín', acronym: 'EPSS Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINSAP' },
  { match: /moa nickel/i, officialName: 'Empresa Pedro Sotto Alba Moa Nickel S.A.', acronym: 'Moa Nickel S.A.', legalNature: LegalNature.SME_LLC, parentAgency: 'MINEM' },
  { match: /reynerio almaguer/i, officialName: 'Cooperativa de Créditos y Servicios Reynerio Almaguer', acronym: 'CCS Reynerio Almaguer', legalNature: LegalNature.COOPERATIVE, parentAgency: 'ANAP' },
  { match: /propaganda y eventos/i, officialName: 'Empresa de Propaganda y Eventos, UEB Las Tunas', acronym: 'UEB Propaganda Las Tunas', legalNature: LegalNature.UEB },
  { match: /lidio ram[oó]n p[eé]rez/i, officialName: 'Central Termoeléctrica Lidio Ramón Pérez (Felton)', acronym: 'CTE Felton', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'UNE / MINEM' },
  { match: /axess.*granma/i, officialName: 'Empresa Comercializadora AXESS, Unidad Comercial Granma', acronym: 'AXESS Granma', legalNature: LegalNature.UEB, parentAgency: 'MITRANS' },
  { match: /axess.*holgu[ií]n/i, officialName: 'Empresa Comercializadora AXESS Holguín', acronym: 'AXESS Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MITRANS' },
  { match: /siprot/i, officialName: 'Empresa Provincial de Seguridad y Protección Luis Ramírez López (SIPROT)', acronym: 'SIPROT', legalNature: LegalNature.STATE_ENTERPRISE },
  { match: /el[eé]ctrica.*holgu[ií]n/i, officialName: 'Empresa Eléctrica Holguín', acronym: 'EE Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'UNE / MINEM' },
  { match: /el[eé]ctrica.*las tunas/i, officialName: 'Empresa Eléctrica Las Tunas', acronym: 'EE Las Tunas', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'UNE / MINEM' },
  { match: /el[eé]ctrica.*granma/i, officialName: 'Empresa Eléctrica Granma', acronym: 'EE Granma', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'UNE / MINEM' },
  { match: /apro[bv]echamiento hidr[aá]ulico/i, officialName: 'Empresa de Aprovechamiento Hidráulico Las Tunas', acronym: 'EAH Las Tunas', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'INRH' },
  { match: /prefabricado y premezclado/i, officialName: 'Empresa de Prefabricado y Premezclado, UEB Holguín', acronym: 'UEB Prefabricado Holguín', legalNature: LegalNature.UEB, parentAgency: 'MICONS' },
  { match: /s[uú]per r[aá]pidos/i, officialName: 'Comercializadora y Envíos SÚPER RÁPIDOS C.G. S.R.L.', acronym: 'SÚPER RÁPIDOS S.R.L.', legalNature: LegalNature.SME_LLC },
  { match: /la lucecita/i, officialName: 'Sociedad Mercantil La Lucecita S.U.R.L.', acronym: 'La Lucecita S.U.R.L.', legalNature: LegalNature.SME_LLC },
  { match: /restaurante venecia/i, officialName: 'UEB Restaurante Venecia', acronym: 'UEB Restaurante Venecia', legalNature: LegalNature.UEB },
  { match: /transtur/i, officialName: 'Empresa de Transporte Turístico TRANSTUR S.A.', acronym: 'TRANSTUR S.A.', legalNature: LegalNature.SME_LLC, parentAgency: 'MINTUR' },
  { match: /insmet|meteorolog/i, officialName: 'Instituto de Meteorología (INSMET) CITMA', acronym: 'INSMET', legalNature: LegalNature.OTHER, parentAgency: 'CITMA' },
  { match: /ctc comit[eé]/i, officialName: 'CTC Comité Provincial Las Tunas', acronym: 'CTC Las Tunas', legalNature: LegalNature.OTHER },
  { match: /divep.*las tunas/i, officialName: 'Empresa Comercializadora DIVEP, UEB Las Tunas', acronym: 'DIVEP Las Tunas', legalNature: LegalNature.UEB, parentAgency: 'MINDUS' },
  { match: /divep.*holgu[ií]n/i, officialName: 'Empresa Comercializadora DIVEP, UEB Holguín', acronym: 'DIVEP Holguín', legalNature: LegalNature.UEB, parentAgency: 'MINDUS' },
  { match: /gelma.*integral/i, officialName: 'Empresa de Suministros Agropecuarios Holguín, UEB Integral Mayorista (GELMA)', acronym: 'GELMA Mayorista Holguín', legalNature: LegalNature.UEB, parentAgency: 'MINAG' },
  { match: /gelma/i, officialName: 'Empresa de Suministros Agropecuarios Holguín, UEB de Servicio (GELMA)', acronym: 'GELMA Servicio Holguín', legalNature: LegalNature.UEB, parentAgency: 'MINAG' },
  { match: /palmares/i, officialName: 'Sucursal Extrahotelera Palmares Las Tunas', acronym: 'Palmares Las Tunas', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINTUR' },
  { match: /provari/i, officialName: 'Empresa de Producciones Varias, UEB PROVARI Holguín', acronym: 'PROVARI Holguín', legalNature: LegalNature.UEB, parentAgency: 'MININT' },
  { match: /coingex/i, officialName: 'Empresa de Construcción y Montaje de Granma (COINGEX)', acronym: 'COINGEX Granma', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MICONS' },
  { match: /imprenta lugones/i, officialName: 'Proyecto de Desarrollo Local Imprenta Lugones', acronym: 'PDL Imprenta Lugones', legalNature: LegalNature.OTHER },
  { match: /universidad de moa/i, officialName: 'Universidad de Moa Dr. Antonio Núñez Jiménez', acronym: 'Universidad de Moa', legalNature: LegalNature.OTHER, parentAgency: 'MES' },
  { match: /serconi/i, officialName: 'Empresa de Servicios Técnicos de Computación, Comunicaciones y Electrónica del Níquel (SERCONI)', acronym: 'SERCONI', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINEM' },
  { match: /ismael acosta/i, officialName: 'Ismael Acosta Castillo', acronym: 'TCP Ismael Acosta', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /ovidio miguel/i, officialName: 'Ovidio Miguel López', acronym: 'TCP Ovidio Miguel López', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /quincea[ñn]era/i, officialName: 'Unidad Empresarial de Base La Quinceañera (EPAG)', acronym: 'UEB La Quinceañera', legalNature: LegalNature.UEB },
  { match: /flora y fauna/i, officialName: 'Empresa de Flora y Fauna Holguín', acronym: 'Flora y Fauna Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINAG' },
  { match: /pescatun/i, officialName: 'Empresa Pesquera Las Tunas (PESCATUN)', acronym: 'PESCATUN', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINAL' },
  { match: /comit[eé] provincial del partido/i, officialName: 'Comité Provincial del Partido Comunista de Cuba en Las Tunas', acronym: 'PCC Las Tunas', legalNature: LegalNature.OTHER },
  { match: /limpieza villamar/i, officialName: 'Sociedad de Responsabilidad Limitada Limpieza Villamar-Rodríguez S.R.L.', acronym: 'Limpieza Villamar S.R.L.', legalNature: LegalNature.SME_LLC },
  { match: /rafael ochoa/i, officialName: 'Rafael Ochoa Garcés', acronym: 'TCP Rafael Ochoa Garcés', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /ingenier[ií]a no\.?\s*25/i, officialName: 'Empresa Constructora de Obras de Ingeniería No. 25 de Villa Clara', acronym: 'ECOI No. 25 Villa Clara', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MICONS' },
  { match: /electromec[aá]nica villa clara/i, officialName: 'Empresa Electromecánica Villa Clara', acronym: 'Electromecánica Villa Clara', legalNature: LegalNature.STATE_ENTERPRISE },
  { match: /robier font/i, officialName: 'Robier Font Fuente', acronym: 'TCP Robier Font Fuente', legalNature: LegalNature.SELF_EMPLOYED },
  { match: /c[aá]rnica holgu[ií]n/i, officialName: 'Empresa Cárnica Holguín', acronym: 'Cárnica Holguín', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINAL' },
  { match: /materias primas granma/i, officialName: 'Empresa de Recuperación de Materias Primas Granma', acronym: 'ERMP Granma', legalNature: LegalNature.STATE_ENTERPRISE, parentAgency: 'MINDUS' },
  { match: /esuni/i, officialName: 'Empresa de Servicios Comandante Camilo Cienfuegos Gorriarán (ESUNI), UEB Mayarí', acronym: 'ESUNI Mayarí', legalNature: LegalNature.UEB },
];

const MONTHS: Record<string, string> = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
};

function parseEntryDate(raw: string, year: number): Date {
  const m = raw.trim().match(/^([A-Za-z]{3})\s+(\d{1,2})$/);
  if (m && MONTHS[m[1]]) {
    return new Date(`${year}-${MONTHS[m[1]]}-${m[2].padStart(2, '0')}`);
  }
  return new Date(`${year}-01-01`);
}

function parseUsDate(raw: string): Date | null {
  const clean = raw.trim();
  if (!clean) return null;
  const m = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  return new Date(`${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`);
}

function parseDictDate(d: string, m: string, y: string): Date | null {
  const dd = Number(d.trim());
  const mm = Number(m.trim());
  const yy = Number(y.trim());
  if (!dd || !mm || !yy || yy < 2000) return null;
  return new Date(
    `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`,
  );
}

function parseInstrument(ecieCode: string, typeText: string): {
  category: InstrumentCategory;
  subNumber: number | null;
} {
  const normalized = ecieCode.trim();
  const parts = normalized.replace(/^ECIE\s+/i, '').split('-');
  if (parts.length <= 3) {
    return { category: InstrumentCategory.MASTER_CONTRACT, subNumber: null };
  }
  const last = parts[parts.length - 1];
  const subNum = Number(last) || null;
  if (/supl/i.test(typeText)) {
    return { category: InstrumentCategory.ADDENDUM, subNumber: subNum };
  }
  if (/espec[ií]f/i.test(typeText)) {
    return { category: InstrumentCategory.SPECIFIC_CONTRACT, subNumber: subNum };
  }
  if (last.length === 2 && last.startsWith('0')) {
    return { category: InstrumentCategory.SPECIFIC_CONTRACT, subNumber: subNum };
  }
  return { category: InstrumentCategory.ADDENDUM, subNumber: subNum };
}

function mapContractTypeCode(typeText: string): string {
  const t = typeText.toLowerCase();
  if (/alquiler/.test(t)) return 'ALQUILER_EQUIPOS';
  if (/capacitaci[oó]n|educaci[oó]n vial|curso/.test(t)) return 'CAPACITACION';
  if (/seguridad|protecci[oó]n|detective|mica|sellaje/.test(t)) return 'SEGURIDAD_PROTECCION';
  if (/ejecuci[oó]n de obra/.test(t)) return 'EJECUCION_OBRA';
  if (/transport|adhesi[oó]n/.test(t)) return 'TRANSPORTACION';
  if (/investigaci[oó]n|investigaciones/.test(t)) return 'INVESTIGACION';
  if (/suministro/.test(t)) return 'SUMINISTRO';
  if (/compra[\s-]*venta/.test(t)) return 'COMPRAVENTA';
  return 'PRESTACION_SERVICIOS';
}

function mapAreaCode(areaText: string): string {
  const a = areaText.trim().toLowerCase();
  if (/cliente.*12/.test(a)) return 'CLIENTE_12';
  if (/cliente.*10/.test(a)) return 'CLIENTE_10';
  if (/cliente.*7/.test(a)) return 'CLIENTE_7';
  if (/cliente.*6/.test(a)) return 'CLIENTE_6';
  if (/cliente.*4/.test(a)) return 'CLIENTE_4';
  if (/cliente.*3/.test(a)) return 'CLIENTE_3';
  if (/cliente.*2/.test(a)) return 'CLIENTE_2';
  if (/cliente.*1/.test(a)) return 'CLIENTE_1';
  if (/transm/.test(a)) return 'CO_TRANSMISION';
  if (/construcci[oó]n|contrucci[oó]n|invers/.test(a)) return 'CONST_INV';
  if (/equipo|transp|tr[aá]fico/.test(a)) return 'EQ_TRANSP';
  if (/seguridad/.test(a)) return 'SEG_PROT';
  if (/recursos humanos/.test(a)) return 'RRHH';
  if (/organizaci[oó]n/.test(a)) return 'ORG_SISTEMA';
  if (/comunic|inform[aá]tica/.test(a)) return 'COMUNICACIONES';
  if (/energ/.test(a)) return 'ENERGETICA';
  return 'CO_COMPRAS_SERV';
}

function parseAmount(raw: string): { type: AmountType; amount: number | null } {
  const clean = raw.trim();
  if (!clean || /no refiere/i.test(clean)) {
    return { type: AmountType.NO_VALUE_REFERRED, amount: null };
  }
  if (/sumatoria/i.test(clean)) {
    return { type: AmountType.SUMMATION, amount: null };
  }
  // Soporta "15,000,000.00" y "151 141,00"
  let numStr = clean.replace(/\s+/g, '');
  if (/^\d+,\d{2}$/.test(numStr)) {
    numStr = numStr.replace(',', '.');
  } else {
    numStr = numStr.replace(/,/g, '');
  }
  const parsed = Number.parseFloat(numStr);
  if (Number.isNaN(parsed)) {
    return { type: AmountType.NO_VALUE_REFERRED, amount: null };
  }
  return { type: AmountType.FIXED_AMOUNT, amount: parsed };
}

function parseValidity(raw: string, signDate: Date | null): {
  type: ValidityType;
  expirationDate: Date | null;
  description: string | null;
} {
  const clean = raw.trim();
  if (!clean) {
    return {
      type: ValidityType.OBLIGATIONS_FULFILLMENT,
      expirationDate: null,
      description: 'Pendiente de definir',
    };
  }
  if (/indefinido/i.test(clean)) {
    return {
      type: ValidityType.INDEFINITE,
      expirationDate: null,
      description: 'Indefinido',
    };
  }
  if (/cmpto|cumplimiento/i.test(clean)) {
    return {
      type: ValidityType.OBLIGATIONS_FULFILLMENT,
      expirationDate: null,
      description: 'Cumplimiento de las Obligaciones',
    };
  }
  const exact = parseUsDate(clean);
  if (exact) {
    return {
      type: ValidityType.SPECIFIC_DATE,
      expirationDate: exact,
      description: null,
    };
  }
  const yearsMatch = clean.match(/(\d+)\s*a[ñn]o/i);
  if (yearsMatch && signDate) {
    const exp = new Date(signDate);
    exp.setUTCFullYear(exp.getUTCFullYear() + Number(yearsMatch[1]));
    return {
      type: ValidityType.SPECIFIC_DATE,
      expirationDate: exp,
      description: clean,
    };
  }
  return {
    type: ValidityType.SPECIFIC_DATE,
    expirationDate: null,
    description: clean,
  };
}

function extractCounterpartyContractNo(typeText: string): string | null {
  const cleaned = typeText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  if (/no\.?\s*_+\s*\/?\s*\d{0,4}$/i.test(cleaned)) return null;
  return cleaned.length <= 120 ? cleaned : cleaned.slice(0, 120);
}

function resolveCanonicalCounterparty(rawEntity: string): CanonicalCounterparty {
  const clean = rawEntity.replace(/\s+/g, ' ').trim();
  for (const cp of CANONICAL_COUNTERPARTIES) {
    if (cp.match.test(clean)) {
      return cp;
    }
  }
  return {
    match: /.*/,
    officialName: clean,
    acronym: clean.slice(0, 55),
    legalNature: LegalNature.STATE_ENTERPRISE,
  };
}

async function syncYear(
  manager: EntityManager,
  year: number,
  rows: readonly RawRegistryRow[],
  sets: {
    approvedCompany: Set<number>;
    pendingCompany: Set<number>;
    rejectedCompany: Set<number>;
    cancelled: Set<number>;
    archivedGrey: Set<number>;
    comments: Record<number, string>;
  },
  maps: {
    types: Map<string, ContractType>;
    areas: Map<string, SpecializedArea>;
    counterpartiesByAcronym: Map<string, Counterparty>;
    counterpartiesByOfficial: Map<string, Counterparty>;
  },
): Promise<{ inserted: number; updated: number; newCounterparties: number }> {
  let inserted = 0;
  let updated = 0;
  let newCounterparties = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const [
      excelRow,
      entryDateRaw,
      entityRaw,
      typeTextRaw,
      ecieCodeRaw,
      signDateRaw,
      subjectRaw,
      dictD,
      dictM,
      dictY,
      areaRaw,
      valueRaw,
      validityRaw,
      uebRefRaw,
      colORaw,
    ] = row;

    const consecutiveNumber = i + 1;
    const ecieInternalCode = ecieCodeRaw.replace(/\s+/g, ' ').trim();
    const canonical = resolveCanonicalCounterparty(entityRaw);

    let counterparty =
      maps.counterpartiesByAcronym.get(canonical.acronym) ??
      maps.counterpartiesByOfficial.get(canonical.officialName);

    if (!counterparty) {
      counterparty = await manager.save(
        manager.create(Counterparty, {
          officialName: canonical.officialName,
          acronym: canonical.acronym,
          parentAgency: canonical.parentAgency ?? null,
          taxOrReeupCode: canonical.taxOrReeupCode ?? null,
          legalNature: canonical.legalNature,
          isActive: true,
        }),
      );
      maps.counterpartiesByAcronym.set(canonical.acronym, counterparty);
      maps.counterpartiesByOfficial.set(canonical.officialName, counterparty);
      newCounterparties += 1;
    }

    const contractType = maps.types.get(mapContractTypeCode(typeTextRaw))!;
    const specializedArea = maps.areas.get(mapAreaCode(areaRaw))!;
    const { category, subNumber } = parseInstrument(ecieInternalCode, typeTextRaw);
    const signDate = parseUsDate(signDateRaw);
    const amountParsed = parseAmount(valueRaw);
    const validityParsed = parseValidity(validityRaw, signDate);

    let approvalStatus = RequestStatus.APPROVED_OK;
    if (sets.cancelled.has(excelRow)) {
      approvalStatus = RequestStatus.CANCELLED;
    } else if (sets.rejectedCompany.has(excelRow)) {
      approvalStatus = RequestStatus.REJECTED_COMPANY;
    } else if (sets.pendingCompany.has(excelRow)) {
      approvalStatus = RequestStatus.PENDING_COMPANY;
    } else if (sets.approvedCompany.has(excelRow)) {
      approvalStatus = RequestStatus.APPROVED_COMPANY;
    } else if (!subjectRaw.trim()) {
      approvalStatus = RequestStatus.MISSING_DATA;
    }

    const colOClean = colORaw.trim();
    let economyArchiveStatus = EconomyArchiveStatus.PENDING;
    if (/^ok$/i.test(colOClean)) {
      economyArchiveStatus = EconomyArchiveStatus.ARCHIVED_OK;
    } else if (colOClean.length > 0 && !/^cancelado$/i.test(colOClean)) {
      economyArchiveStatus = EconomyArchiveStatus.WITH_OBSERVATIONS;
    } else if (sets.archivedGrey.has(excelRow)) {
      economyArchiveStatus = EconomyArchiveStatus.ARCHIVED_OK;
    }

    const remarkParts: string[] = [];
    if (colOClean && !/^ok$/i.test(colOClean)) {
      remarkParts.push(colOClean);
    }
    if (sets.comments[excelRow]) {
      remarkParts.push(sets.comments[excelRow]);
    }
    const remarks = remarkParts.length > 0 ? remarkParts.join(' | ') : null;

    const subject =
      subjectRaw.trim() ||
      `${typeTextRaw.trim() || 'Contrato'} con ${canonical.acronym} (datos pendientes de completar en registro).`;

    const payload = {
      registrationYear: year,
      consecutiveNumber,
      ecieInternalCode,
      counterpartyContractNumber: extractCounterpartyContractNo(typeTextRaw),
      instrumentCategory: category,
      subInstrumentNumber: subNumber,
      counterparty,
      counterpartyId: counterparty.id,
      contractType,
      contractTypeId: contractType.id,
      specializedArea,
      specializedAreaId: specializedArea.id,
      subject,
      uebEntryDate: parseEntryDate(entryDateRaw, year),
      legalOpinionDate: parseDictDate(dictD, dictM, dictY),
      signatureDate: signDate,
      amountType: amountParsed.type,
      amount: amountParsed.amount,
      currency: 'CUP',
      validityType: validityParsed.type,
      expirationDate: validityParsed.expirationDate,
      validityDescription: validityParsed.description,
      approvalStatus,
      economyArchiveStatus,
      uebMinutesReference: uebRefRaw.replace(/\s+/g, ' ').trim() || null,
      remarks,
    };

    const existing = await manager.findOne(ContractRequest, {
      where: { ecieInternalCode },
    });

    if (existing) {
      Object.assign(existing, payload);
      await manager.save(ContractRequest, existing);
      updated += 1;
    } else {
      await manager.save(ContractRequest, manager.create(ContractRequest, payload));
      inserted += 1;
    }
  }

  return { inserted, updated, newCounterparties };
}

async function resolveAllHierarchies(manager: EntityManager): Promise<number> {
  const all = await manager.find(ContractRequest);
  const byCode = new Map(all.map((c) => [c.ecieInternalCode, c]));
  let linked = 0;

  for (const contract of all) {
    const parts = contract.ecieInternalCode.replace(/^ECIE\s+/i, '').split('-');
    if (parts.length <= 3) continue;
    const parentCode = `ECIE ${parts.slice(0, -1).join('-')}`;
    const parent = byCode.get(parentCode);
    if (parent && parent.id !== contract.id && contract.parentContractId !== parent.id) {
      contract.parentContractId = parent.id;
      await manager.save(ContractRequest, contract);
      linked += 1;
    }
  }

  return linked;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const dataSource = app.get(DataSource);

    await dataSource.transaction(async (manager) => {
      for (const area of EXTRA_AREAS) {
        const exists = await manager.findOne(SpecializedArea, {
          where: { code: area.code },
        });
        if (!exists) {
          await manager.save(manager.create(SpecializedArea, area));
        }
      }

      const types = new Map(
        (await manager.find(ContractType)).map((t) => [t.code, t]),
      );
      const areas = new Map(
        (await manager.find(SpecializedArea)).map((a) => [a.code, a]),
      );
      const allCps = await manager.find(Counterparty);
      const counterpartiesByAcronym = new Map(
        allCps.filter((c) => c.acronym).map((c) => [c.acronym!, c]),
      );
      const counterpartiesByOfficial = new Map(
        allCps.map((c) => [c.officialName, c]),
      );

      const maps = {
        types,
        areas,
        counterpartiesByAcronym,
        counterpartiesByOfficial,
      };

      const res2025 = await syncYear(
        manager,
        2025,
        ROWS_2025,
        {
          approvedCompany: APPROVED_COMPANY_ROWS_2025,
          pendingCompany: PENDING_COMPANY_ROWS_2025,
          rejectedCompany: REJECTED_COMPANY_ROWS_2025,
          cancelled: CANCELLED_ROWS_2025,
          archivedGrey: ARCHIVED_GREY_ROWS_2025,
          comments: OFC_COMMENTS_2025,
        },
        maps,
      );

      const res2026 = await syncYear(
        manager,
        2026,
        ROWS_2026,
        {
          approvedCompany: APPROVED_COMPANY_ROWS_2026,
          pendingCompany: PENDING_COMPANY_ROWS_2026,
          rejectedCompany: REJECTED_COMPANY_ROWS_2026,
          cancelled: CANCELLED_ROWS_2026,
          archivedGrey: ARCHIVED_GREY_ROWS_2026,
          comments: OFC_COMMENTS_2026,
        },
        maps,
      );

      const newlyLinked = await resolveAllHierarchies(manager);

      console.log('=== RESUMEN DE SINCRONIZACIÓN REGISTRO DEL CC ===');
      console.log('2025:', res2025);
      console.log('2026:', res2026);
      console.log('Nuevas relaciones padre-hijo vinculadas:', newlyLinked);
    });
  } finally {
    await app.close();
  }
}

bootstrap().catch((error: unknown) => {
  console.error('Error al sincronizar Registro del CC:', error);
  process.exitCode = 1;
});
