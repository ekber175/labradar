import { z } from 'zod';
import type {
  DataQualityIssue,
  DataQualityReport,
  LabParameterKey,
  LoincCode,
  MedicationStatus,
  NormalizedMedication,
  NormalizedObservation,
  NormalizedPatient,
  PatientInput,
  RawLabObservation,
  StandardUnit,
  UnitConversionRecord,
} from '../types';

export interface LabParameterSpec {
  key: LabParameterKey;
  loincCode: LoincCode;
  displayName: string;
  standardUnit: StandardUnit;
  ucumCode: string;
  min: number;
  max: number;
  aliases: string[];
  unitConverters: Record<
    string,
    {
      convert: (value: number) => number;
      converted: boolean;
      formula: string;
    }
  >;
}

export function normalizeText(input: string): string {
  return input
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function normalizeUnitKey(unit: string): string {
  return unit
    .trim()
    .replace(/[µμ]/g, 'u')
    .replace(/²/g, '2')
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function roundTo(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export const LAB_PARAMETER_SPECS: Record<LabParameterKey, LabParameterSpec> = {
  egfr: {
    key: 'egfr',
    loincCode: '62238-1',
    displayName: 'eGFR (CKD-EPI)',
    standardUnit: 'mL/min/1.73m2',
    ucumCode: 'mL/min/{1.73_m2}',
    min: 1,
    max: 200,
    aliases: ['egfr', 'egfr (ckd-epi)', 'gfr', 'ckd-epi', '62238-1'],
    unitConverters: {
      'ml/min/1.73m2': { convert: (v) => v, converted: false, formula: 'mL/min/1.73m2 * 1' },
      'ml/min/{1.73_m2}': { convert: (v) => v, converted: false, formula: 'mL/min/1.73m2 * 1' },
      'ml/min': { convert: (v) => v, converted: true, formula: 'mL/min -> mL/min/1.73m2 (* 1)' },
      'ml/dk/1.73m2': {
        convert: (v) => v,
        converted: true,
        formula: 'mL/dk/1.73m2 -> mL/min/1.73m2 (* 1)',
      },
    },
  },
  creatinine: {
    key: 'creatinine',
    loincCode: '2160-0',
    displayName: 'Kreatinin',
    standardUnit: 'mg/dL',
    ucumCode: 'mg/dL',
    min: 0.1,
    max: 30.0,
    aliases: ['creatinine', 'kreatinin', 'cr', 'crea', 'serum creatinine', '2160-0'],
    unitConverters: {
      'mg/dl': { convert: (v) => v, converted: false, formula: 'mg/dL * 1' },
      'umol/l': { convert: (v) => v / 88.4, converted: true, formula: 'umol/L / 88.4' },
      'micromol/l': { convert: (v) => v / 88.4, converted: true, formula: 'umol/L / 88.4' },
    },
  },
  glucose: {
    key: 'glucose',
    loincCode: '2345-7',
    displayName: 'Glukoz',
    standardUnit: 'mg/dL',
    ucumCode: 'mg/dL',
    min: 15,
    max: 1500,
    aliases: [
      'glucose',
      'glukoz',
      'glikoz',
      'aclik kan sekeri',
      'aks',
      'kan sekeri',
      'fasting glucose',
      '2345-7',
    ],
    unitConverters: {
      'mg/dl': { convert: (v) => v, converted: false, formula: 'mg/dL * 1' },
      'mmol/l': { convert: (v) => v * 18.02, converted: true, formula: 'mmol/L * 18.02' },
    },
  },
  hba1c: {
    key: 'hba1c',
    loincCode: '4548-4',
    displayName: 'HbA1c',
    standardUnit: '%',
    ucumCode: '%',
    min: 3.0,
    max: 25.0,
    aliases: ['hba1c', 'a1c', 'hemoglobin a1c', 'glikoze hemoglobin', '4548-4'],
    unitConverters: {
      '%': { convert: (v) => v, converted: false, formula: '% * 1' },
      percent: { convert: (v) => v, converted: true, formula: 'percent -> % (* 1)' },
      ngsp: { convert: (v) => v, converted: true, formula: 'NGSP -> % (* 1)' },
      '%(ngsp)': { convert: (v) => v, converted: true, formula: '% (NGSP) -> % (* 1)' },
      'mmol/mol': {
        convert: (v) => v * 0.0915 + 2.15,
        converted: true,
        formula: '(mmol/mol * 0.0915) + 2.15',
      },
      ifcc: {
        convert: (v) => v * 0.0915 + 2.15,
        converted: true,
        formula: '(mmol/mol * 0.0915) + 2.15',
      },
    },
  },
  hemoglobin: {
    key: 'hemoglobin',
    loincCode: '718-7',
    displayName: 'Hemoglobin',
    standardUnit: 'g/dL',
    ucumCode: 'g/dL',
    min: 2.0,
    max: 25.0,
    aliases: ['hemoglobin', 'hgb', 'hb', '718-7'],
    unitConverters: {
      'g/dl': { convert: (v) => v, converted: false, formula: 'g/dL * 1' },
      'gr/dl': { convert: (v) => v, converted: true, formula: 'gr/dL -> g/dL (* 1)' },
      'gm/dl': { convert: (v) => v, converted: true, formula: 'gm/dL -> g/dL (* 1)' },
      'g/l': { convert: (v) => v / 10, converted: true, formula: 'g/L / 10' },
      'gr/l': { convert: (v) => v / 10, converted: true, formula: 'gr/L / 10' },
      'gm/l': { convert: (v) => v / 10, converted: true, formula: 'gm/L / 10' },
    },
  },
  potassium: {
    key: 'potassium',
    loincCode: '2823-3',
    displayName: 'Potasyum (K+)',
    standardUnit: 'mmol/L',
    ucumCode: 'mmol/L',
    min: 1.5,
    max: 10.0,
    aliases: ['potassium', 'potasyum', 'potasyum (k+)', 'k', 'k+', 'serum potassium', '2823-3'],
    unitConverters: {
      'mmol/l': { convert: (v) => v, converted: false, formula: 'mmol/L * 1' },
      'meq/l': { convert: (v) => v * 1, converted: true, formula: 'mEq/L * 1' },
    },
  },
  alt: {
    key: 'alt',
    loincCode: '1742-6',
    displayName: 'ALT',
    standardUnit: 'U/L',
    ucumCode: 'U/L',
    min: 0,
    max: 10000,
    aliases: [
      'alt',
      'sgpt',
      'alanin aminotransferaz',
      'alanine aminotransferase',
      'alt (sgpt)',
      '1742-6',
    ],
    unitConverters: {
      'u/l': { convert: (v) => v, converted: false, formula: 'U/L * 1' },
      'iu/l': { convert: (v) => v, converted: true, formula: 'IU/L -> U/L (* 1)' },
      'unit/l': { convert: (v) => v, converted: true, formula: 'unit/L -> U/L (* 1)' },
    },
  },
};

const PARAMETER_ALIAS_MAP: Map<string, LabParameterSpec> = new Map();
for (const spec of Object.values(LAB_PARAMETER_SPECS)) {
  for (const alias of spec.aliases) {
    PARAMETER_ALIAS_MAP.set(normalizeText(alias), spec);
  }
}

export const rawLabObservationSchema = z.object({
  id: z.string().min(1),
  parameter: z.string(),
  value: z.union([z.number(), z.string()]),
  unit: z.string(),
  date: z.string(),
  source: z.string().optional(),
});

export const rawMedicationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  status: z.string(),
  dose: z.string().optional(),
  frequency: z.string().optional(),
  startDate: z.string().optional(),
  rxNormCode: z.string().optional(),
  atcCode: z.string().optional(),
});

export const patientInputSchema = z.object({
  patient: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    birthDate: z.string().optional(),
    gender: z.enum(['male', 'female', 'other', 'unknown']).optional(),
  }),
  observations: z.array(rawLabObservationSchema),
  medications: z.array(rawMedicationSchema),
});

function parseNumericValue(raw: number | string): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (!/^[+-]?(\d+([.,]\d+)?|[.,]\d+)$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseIsoDate(rawDate: string): { effectiveDateTime: string; dateMs: number } | null {
  const trimmed = rawDate.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const ms = Date.UTC(year, month - 1, day);
    const check = new Date(ms);
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return null;
    }
    return { effectiveDateTime: trimmed, dateMs: ms };
  }

  const isoDateTimeMatch =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:\d{2})$/.exec(
      trimmed,
    );
  if (isoDateTimeMatch) {
    const year = Number(isoDateTimeMatch[1]);
    const month = Number(isoDateTimeMatch[2]);
    const day = Number(isoDateTimeMatch[3]);
    const dateCheck = new Date(Date.UTC(year, month - 1, day));
    if (
      dateCheck.getUTCFullYear() !== year ||
      dateCheck.getUTCMonth() !== month - 1 ||
      dateCheck.getUTCDate() !== day
    ) {
      return null;
    }
    const ms = Date.parse(trimmed);
    if (Number.isNaN(ms)) {
      return null;
    }
    return { effectiveDateTime: trimmed, dateMs: ms };
  }

  return null;
}

function normalizeMedicationStatus(rawStatus: string): MedicationStatus {
  const key = normalizeText(rawStatus);
  if (key === 'active' || key === 'aktif') return 'active';
  if (key === 'stopped' || key === 'durduruldu' || key === 'kesildi') return 'stopped';
  if (key === 'completed' || key === 'tamamlandi') return 'completed';
  if (key === 'inactive' || key === 'pasif') return 'inactive';
  return 'unknown';
}

function resolveParameterSpec(rawParameter: string): LabParameterSpec | null {
  const normalized = normalizeText(rawParameter);
  return PARAMETER_ALIAS_MAP.get(normalized) ?? null;
}

export interface NormalizationOutput {
  patient: NormalizedPatient;
  normalizedObservations: NormalizedObservation[];
  validObservations: NormalizedObservation[];
  quarantinedObservations: NormalizedObservation[];
  medications: NormalizedMedication[];
  dataQuality: DataQualityReport;
}

export function normalizeObservation(
  raw: RawLabObservation,
): {
  observation: NormalizedObservation;
  issue?: DataQualityIssue;
  conversion?: UnitConversionRecord;
} {
  const spec = resolveParameterSpec(raw.parameter);
  if (!spec) {
    const reason = `Tanınmayan laboratuvar parametresi: "${raw.parameter}".`;
    return {
      observation: {
        id: raw.id,
        parameterKey: null,
        loincCode: null,
        displayName: raw.parameter,
        status: 'QUARANTINED',
        value: null,
        unit: null,
        ucumCode: null,
        rawParameter: raw.parameter,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
        effectiveDateTime: null,
        dateMs: null,
        unitConverted: false,
        quarantineCode: 'UNKNOWN_PARAMETER',
        quarantineReason: reason,
        source: raw.source,
      },
      issue: {
        observationId: raw.id,
        parameter: raw.parameter,
        code: 'UNKNOWN_PARAMETER',
        status: 'QUARANTINED',
        reason,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
      },
    };
  }

  const parsedDate = parseIsoDate(raw.date);
  if (!parsedDate) {
    const reason = `Geçersiz tahlil tarihi: "${raw.date}". ISO tarih biçimi (YYYY-AA-GG) beklenir.`;
    return {
      observation: {
        id: raw.id,
        parameterKey: spec.key,
        loincCode: spec.loincCode,
        displayName: spec.displayName,
        status: 'QUARANTINED',
        value: null,
        unit: spec.standardUnit,
        ucumCode: spec.ucumCode,
        rawParameter: raw.parameter,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
        effectiveDateTime: null,
        dateMs: null,
        unitConverted: false,
        quarantineCode: 'INVALID_DATE',
        quarantineReason: reason,
        source: raw.source,
      },
      issue: {
        observationId: raw.id,
        parameter: spec.displayName,
        code: 'INVALID_DATE',
        status: 'QUARANTINED',
        reason,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
      },
    };
  }

  const parsedValue = parseNumericValue(raw.value);
  if (parsedValue === null) {
    const reason = `Sayısal olmayan veya geçersiz ölçüm değeri: "${String(raw.value)}".`;
    return {
      observation: {
        id: raw.id,
        parameterKey: spec.key,
        loincCode: spec.loincCode,
        displayName: spec.displayName,
        status: 'QUARANTINED',
        value: null,
        unit: spec.standardUnit,
        ucumCode: spec.ucumCode,
        rawParameter: raw.parameter,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
        effectiveDateTime: parsedDate.effectiveDateTime,
        dateMs: parsedDate.dateMs,
        unitConverted: false,
        quarantineCode: 'INVALID_NUMERIC_VALUE',
        quarantineReason: reason,
        source: raw.source,
      },
      issue: {
        observationId: raw.id,
        parameter: spec.displayName,
        code: 'INVALID_NUMERIC_VALUE',
        status: 'QUARANTINED',
        reason,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
      },
    };
  }

  const unitKey = normalizeUnitKey(raw.unit);
  const converter = spec.unitConverters[unitKey];
  if (!converter) {
    const reason = `${spec.displayName} için desteklenmeyen birim: "${raw.unit}". Standart birim: ${spec.standardUnit}.`;
    return {
      observation: {
        id: raw.id,
        parameterKey: spec.key,
        loincCode: spec.loincCode,
        displayName: spec.displayName,
        status: 'QUARANTINED',
        value: null,
        unit: spec.standardUnit,
        ucumCode: spec.ucumCode,
        rawParameter: raw.parameter,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
        effectiveDateTime: parsedDate.effectiveDateTime,
        dateMs: parsedDate.dateMs,
        unitConverted: false,
        quarantineCode: 'UNSUPPORTED_UNIT',
        quarantineReason: reason,
        source: raw.source,
      },
      issue: {
        observationId: raw.id,
        parameter: spec.displayName,
        code: 'UNSUPPORTED_UNIT',
        status: 'QUARANTINED',
        reason,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
      },
    };
  }

  const convertedValue = roundTo(converter.convert(parsedValue), 4);
  const conversionRecord: UnitConversionRecord | undefined = converter.converted
    ? {
        observationId: raw.id,
        parameterKey: spec.key,
        loincCode: spec.loincCode,
        rawValue: parsedValue,
        rawUnit: raw.unit,
        normalizedValue: convertedValue,
        normalizedUnit: spec.standardUnit,
        formula: converter.formula,
      }
    : undefined;

  if (convertedValue < spec.min || convertedValue > spec.max) {
    const reason = `${spec.displayName} değeri (${convertedValue} ${spec.standardUnit}) fizyolojik karantina sınırları [${spec.min} – ${spec.max} ${spec.standardUnit}] dışındadır.`;
    return {
      observation: {
        id: raw.id,
        parameterKey: spec.key,
        loincCode: spec.loincCode,
        displayName: spec.displayName,
        status: 'QUARANTINED',
        value: convertedValue,
        unit: spec.standardUnit,
        ucumCode: spec.ucumCode,
        rawParameter: raw.parameter,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
        effectiveDateTime: parsedDate.effectiveDateTime,
        dateMs: parsedDate.dateMs,
        unitConverted: converter.converted,
        conversionFormula: converter.converted ? converter.formula : undefined,
        quarantineCode: 'OUT_OF_PHYSIOLOGICAL_RANGE',
        quarantineReason: reason,
        source: raw.source,
      },
      issue: {
        observationId: raw.id,
        parameter: spec.displayName,
        code: 'OUT_OF_PHYSIOLOGICAL_RANGE',
        status: 'QUARANTINED',
        reason,
        rawValue: raw.value,
        rawUnit: raw.unit,
        rawDate: raw.date,
        normalizedValue: convertedValue,
        normalizedUnit: spec.standardUnit,
        expectedRange: { min: spec.min, max: spec.max, unit: spec.standardUnit },
      },
      conversion: conversionRecord,
    };
  }

  return {
    observation: {
      id: raw.id,
      parameterKey: spec.key,
      loincCode: spec.loincCode,
      displayName: spec.displayName,
      status: 'VALID',
      value: convertedValue,
      unit: spec.standardUnit,
      ucumCode: spec.ucumCode,
      rawParameter: raw.parameter,
      rawValue: raw.value,
      rawUnit: raw.unit,
      rawDate: raw.date,
      effectiveDateTime: parsedDate.effectiveDateTime,
      dateMs: parsedDate.dateMs,
      unitConverted: converter.converted,
      conversionFormula: converter.converted ? converter.formula : undefined,
      source: raw.source,
    },
    conversion: conversionRecord,
  };
}

export function normalizePatientInput(input: PatientInput): NormalizationOutput {
  const parsed = patientInputSchema.parse(input);

  const patient: NormalizedPatient = {
    id: parsed.patient.id.trim(),
    name: parsed.patient.name.trim(),
    birthDate: parsed.patient.birthDate,
    gender: parsed.patient.gender ?? 'unknown',
  };

  const medications: NormalizedMedication[] = parsed.medications.map((med) => {
    const status = normalizeMedicationStatus(med.status);
    return {
      id: med.id.trim(),
      name: med.name.trim(),
      normalizedName: normalizeText(med.name),
      status,
      isActive: status === 'active',
      dose: med.dose,
      frequency: med.frequency,
      startDate: med.startDate,
      rxNormCode: med.rxNormCode,
      atcCode: med.atcCode,
    };
  });

  const normalizedObservations: NormalizedObservation[] = [];
  const validObservations: NormalizedObservation[] = [];
  const quarantinedObservations: NormalizedObservation[] = [];
  const issues: DataQualityIssue[] = [];
  const conversions: UnitConversionRecord[] = [];

  for (const rawObs of parsed.observations) {
    const result = normalizeObservation(rawObs);
    normalizedObservations.push(result.observation);
    if (result.conversion) {
      conversions.push(result.conversion);
    }
    if (result.observation.status === 'VALID') {
      validObservations.push(result.observation);
    } else {
      quarantinedObservations.push(result.observation);
      if (result.issue) {
        issues.push(result.issue);
      }
    }
  }

  const dataQuality: DataQualityReport = {
    totalObservations: normalizedObservations.length,
    validCount: validObservations.length,
    quarantinedCount: quarantinedObservations.length,
    convertedCount: conversions.length,
    issues,
    conversions,
  };

  return {
    patient,
    normalizedObservations,
    validObservations,
    quarantinedObservations,
    medications,
    dataQuality,
  };
}
