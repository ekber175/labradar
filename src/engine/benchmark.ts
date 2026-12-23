import { roundTo } from './fhir/normalize';
import { analyzePatient } from './analyze';
import type { AnalysisResult, PatientInput, RawLabObservation, RawMedication, RuleId } from './types';

export type BenchmarkCategory =
  | 'RULE_BOUNDARY'
  | 'LONGITUDINAL_TREND'
  | 'UNIT_CONVERSION'
  | 'QUARANTINE_HYGIENE'
  | 'NOISE_SUPPRESSION'
  | 'MULTI_RULE';

export interface BenchmarkScenarioResult {
  id: string;
  category: BenchmarkCategory;
  name: string;
  passed: boolean;
  expectedSummary: string;
  actualSummary: string;
  durationMs: number;
}

export interface BenchmarkSummary {
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  falsePositives: number;
  quarantineCatchRate: number;
  totalDurationMs: number;
}

export interface ValidationBenchmarkReport {
  scenarios: BenchmarkScenarioResult[];
  summary: BenchmarkSummary;
}

interface BenchmarkScenarioSpec {
  id: string;
  category: BenchmarkCategory;
  name: string;
  expectedSummary: string;
  input: PatientInput;
  expectedActionableRules: RuleId[]; // CRITICAL or WARNING alerts expected
  expectedQuarantinedCount?: number;
  verify: (result: AnalysisResult) => { passed: boolean; actualSummary: string };
}

function nowMs(): number {
  if (typeof globalThis.performance !== 'undefined' && typeof globalThis.performance.now === 'function') {
    return globalThis.performance.now();
  }
  return Date.now();
}

function makePatientInput(
  id: string,
  observations: RawLabObservation[],
  medications: RawMedication[] = [],
): PatientInput {
  return {
    patient: {
      id: `bench-${id}`,
      name: `Benchmark Vaka ${id}`,
      gender: 'unknown',
    },
    observations,
    medications,
  };
}

function actionableRuleIds(result: AnalysisResult): RuleId[] {
  return result.alerts
    .filter((a) => a.severity === 'CRITICAL' || a.severity === 'WARNING')
    .map((a) => a.ruleId);
}

function auditStatusOf(result: AnalysisResult, ruleId: RuleId): string {
  return result.auditLog.find((a) => a.ruleId === ruleId)?.status ?? 'MISSING';
}

const BENCHMARK_SCENARIOS: BenchmarkScenarioSpec[] = [
  {
    id: 'BM-01',
    category: 'RULE_BOUNDARY',
    name: 'R01 sınır: Aktif Metformin + eGFR 29 (< 30)',
    expectedSummary: 'R01 CRITICAL tetiklenmeli, R02 tetiklenmemeli',
    input: makePatientInput(
      '01',
      [{ id: 'o1', parameter: 'eGFR', value: 29, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
      [{ id: 'm1', name: 'Metformin 1000 mg', status: 'active' }],
    ),
    expectedActionableRules: ['R01_METFORMIN_EGFR_CONTRA'],
    verify: (res) => {
      const r01 = auditStatusOf(res, 'R01_METFORMIN_EGFR_CONTRA');
      const r02 = auditStatusOf(res, 'R02_METFORMIN_EGFR_REVIEW');
      return {
        passed: r01 === 'TRIGGERED' && r02 === 'NOT_TRIGGERED',
        actualSummary: `R01=${r01}, R02=${r02}`,
      };
    },
  },
  {
    id: 'BM-02',
    category: 'RULE_BOUNDARY',
    name: 'R01/R02 sınır: Aktif Metformin + eGFR 30',
    expectedSummary: 'R01 tetiklenmemeli, R02 WARNING tetiklenmeli',
    input: makePatientInput(
      '02',
      [{ id: 'o1', parameter: 'eGFR', value: 30, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
      [{ id: 'm1', name: 'Metformin 850 mg', status: 'active' }],
    ),
    expectedActionableRules: ['R02_METFORMIN_EGFR_REVIEW'],
    verify: (res) => {
      const r01 = auditStatusOf(res, 'R01_METFORMIN_EGFR_CONTRA');
      const r02 = auditStatusOf(res, 'R02_METFORMIN_EGFR_REVIEW');
      return {
        passed: r01 === 'NOT_TRIGGERED' && r02 === 'TRIGGERED',
        actualSummary: `R01=${r01}, R02=${r02}`,
      };
    },
  },
  {
    id: 'BM-03',
    category: 'RULE_BOUNDARY',
    name: 'R02 üst sınır: Aktif Metformin + eGFR 44',
    expectedSummary: 'R02 WARNING tetiklenmeli, R01 tetiklenmemeli',
    input: makePatientInput(
      '03',
      [{ id: 'o1', parameter: 'eGFR', value: 44, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
      [{ id: 'm1', name: 'Metformin 1000 mg', status: 'active' }],
    ),
    expectedActionableRules: ['R02_METFORMIN_EGFR_REVIEW'],
    verify: (res) => {
      const r01 = auditStatusOf(res, 'R01_METFORMIN_EGFR_CONTRA');
      const r02 = auditStatusOf(res, 'R02_METFORMIN_EGFR_REVIEW');
      return {
        passed: r01 === 'NOT_TRIGGERED' && r02 === 'TRIGGERED',
        actualSummary: `R01=${r01}, R02=${r02}`,
      };
    },
  },
  {
    id: 'BM-04',
    category: 'RULE_BOUNDARY',
    name: 'R02 çıkış sınırı: Aktif Metformin + eGFR 45',
    expectedSummary: 'R01 ve R02 tetiklenmemeli (0 uyarı)',
    input: makePatientInput(
      '04',
      [{ id: 'o1', parameter: 'eGFR', value: 45, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
      [{ id: 'm1', name: 'Metformin 1000 mg', status: 'active' }],
    ),
    expectedActionableRules: [],
    verify: (res) => {
      const r01 = auditStatusOf(res, 'R01_METFORMIN_EGFR_CONTRA');
      const r02 = auditStatusOf(res, 'R02_METFORMIN_EGFR_REVIEW');
      return {
        passed: r01 === 'NOT_TRIGGERED' && r02 === 'NOT_TRIGGERED' && actionableRuleIds(res).length === 0,
        actualSummary: `R01=${r01}, R02=${r02}, actionable=${actionableRuleIds(res).length}`,
      };
    },
  },
  {
    id: 'BM-05',
    category: 'RULE_BOUNDARY',
    name: 'R03 sınır: Aktif İbuprofen + eGFR 44 (< 45)',
    expectedSummary: 'R03 CRITICAL tetiklenmeli',
    input: makePatientInput(
      '05',
      [{ id: 'o1', parameter: 'eGFR', value: 44, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
      [{ id: 'm1', name: 'İbuprofen 600 mg', status: 'active' }],
    ),
    expectedActionableRules: ['R03_NSAID_RENAL_RISK'],
    verify: (res) => {
      const r03 = auditStatusOf(res, 'R03_NSAID_RENAL_RISK');
      return {
        passed: r03 === 'TRIGGERED',
        actualSummary: `R03=${r03}`,
      };
    },
  },
  {
    id: 'BM-06',
    category: 'RULE_BOUNDARY',
    name: 'R03 güvenli sınır: Aktif Diklofenak + eGFR 45',
    expectedSummary: 'R03 tetiklenmemeli (0 uyarı)',
    input: makePatientInput(
      '06',
      [{ id: 'o1', parameter: 'eGFR', value: 45, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
      [{ id: 'm1', name: 'Diklofenak 75 mg', status: 'active' }],
    ),
    expectedActionableRules: [],
    verify: (res) => {
      const r03 = auditStatusOf(res, 'R03_NSAID_RENAL_RISK');
      return {
        passed: r03 === 'NOT_TRIGGERED' && actionableRuleIds(res).length === 0,
        actualSummary: `R03=${r03}`,
      };
    },
  },
  {
    id: 'BM-07',
    category: 'LONGITUDINAL_TREND',
    name: 'R04 eşik: 180 gün içinde tam 2.0 g/dL Hgb düşüşü (14.4 → 12.4)',
    expectedSummary: 'R04 WARNING tetiklenmeli (son değer normal olsa bile)',
    input: makePatientInput('07', [
      { id: 'h1', parameter: 'Hemoglobin', value: 14.4, unit: 'g/dL', date: '2025-01-15' },
      { id: 'h2', parameter: 'Hemoglobin', value: 12.4, unit: 'g/dL', date: '2025-06-15' },
    ]),
    expectedActionableRules: ['R04_HGB_SILENT_DROP'],
    verify: (res) => {
      const r04 = auditStatusOf(res, 'R04_HGB_SILENT_DROP');
      const alert = res.alerts.find((a) => a.ruleId === 'R04_HGB_SILENT_DROP');
      return {
        passed: r04 === 'TRIGGERED' && alert?.computedMetric.value === 2,
        actualSummary: `R04=${r04}, drop=${String(alert?.computedMetric.value ?? 'none')} g/dL`,
      };
    },
  },
  {
    id: 'BM-08',
    category: 'LONGITUDINAL_TREND',
    name: 'R04 eşik altı: 180 gün içinde 1.9 g/dL Hgb düşüşü (14.0 → 12.1)',
    expectedSummary: 'R04 tetiklenmemeli',
    input: makePatientInput('08', [
      { id: 'h1', parameter: 'Hemoglobin', value: 14.0, unit: 'g/dL', date: '2025-02-01' },
      { id: 'h2', parameter: 'Hemoglobin', value: 12.1, unit: 'g/dL', date: '2025-06-01' },
    ]),
    expectedActionableRules: [],
    verify: (res) => {
      const r04 = auditStatusOf(res, 'R04_HGB_SILENT_DROP');
      return {
        passed: r04 === 'NOT_TRIGGERED',
        actualSummary: `R04=${r04}`,
      };
    },
  },
  {
    id: 'BM-09',
    category: 'LONGITUDINAL_TREND',
    name: 'R04 tarih sınırı: Tam 180 gün aralığı dahil edilir',
    expectedSummary: '2025-01-01 → 2025-06-30 (180 gün) için R04 tetiklenmeli',
    input: makePatientInput('09', [
      { id: 'h1', parameter: 'Hemoglobin', value: 15.0, unit: 'g/dL', date: '2025-01-01' },
      { id: 'h2', parameter: 'Hemoglobin', value: 12.5, unit: 'g/dL', date: '2025-06-30' },
    ]),
    expectedActionableRules: ['R04_HGB_SILENT_DROP'],
    verify: (res) => {
      const r04 = auditStatusOf(res, 'R04_HGB_SILENT_DROP');
      return {
        passed: r04 === 'TRIGGERED',
        actualSummary: `R04=${r04} (180 gün)`,
      };
    },
  },
  {
    id: 'BM-10',
    category: 'LONGITUDINAL_TREND',
    name: 'R04 tarih sınırı: 181 gün önceki ölçüm pencere dışı',
    expectedSummary: '2024-12-31 → 2025-06-30 (181 gün) için R04 SKIPPED_INSUFFICIENT_DATA',
    input: makePatientInput('10', [
      { id: 'h1', parameter: 'Hemoglobin', value: 15.0, unit: 'g/dL', date: '2024-12-31' },
      { id: 'h2', parameter: 'Hemoglobin', value: 12.5, unit: 'g/dL', date: '2025-06-30' },
    ]),
    expectedActionableRules: [],
    verify: (res) => {
      const r04 = auditStatusOf(res, 'R04_HGB_SILENT_DROP');
      return {
        passed: r04 === 'SKIPPED_INSUFFICIENT_DATA',
        actualSummary: `R04=${r04} (181 gün)`,
      };
    },
  },
  {
    id: 'BM-11',
    category: 'LONGITUDINAL_TREND',
    name: 'R05 eşik: 365 gün içinde tam %25 eGFR kaybı (80 → 60)',
    expectedSummary: 'R05 CRITICAL tetiklenmeli',
    input: makePatientInput('11', [
      { id: 'e1', parameter: 'eGFR', value: 80, unit: 'mL/min/1.73m2', date: '2024-06-01' },
      { id: 'e2', parameter: 'eGFR', value: 60, unit: 'mL/min/1.73m2', date: '2025-06-01' },
    ]),
    expectedActionableRules: ['R05_EGFR_RAPID_DECLINE'],
    verify: (res) => {
      const r05 = auditStatusOf(res, 'R05_EGFR_RAPID_DECLINE');
      return {
        passed: r05 === 'TRIGGERED',
        actualSummary: `R05=${r05}`,
      };
    },
  },
  {
    id: 'BM-12',
    category: 'LONGITUDINAL_TREND',
    name: 'R05 eşik altı: 365 gün içinde %24.875 eGFR kaybı (80 → 60.1)',
    expectedSummary: 'R05 tetiklenmemeli',
    input: makePatientInput('12', [
      { id: 'e1', parameter: 'eGFR', value: 80, unit: 'mL/min/1.73m2', date: '2024-07-01' },
      { id: 'e2', parameter: 'eGFR', value: 60.1, unit: 'mL/min/1.73m2', date: '2025-06-01' },
    ]),
    expectedActionableRules: [],
    verify: (res) => {
      const r05 = auditStatusOf(res, 'R05_EGFR_RAPID_DECLINE');
      return {
        passed: r05 === 'NOT_TRIGGERED',
        actualSummary: `R05=${r05}`,
      };
    },
  },
  {
    id: 'BM-13',
    category: 'LONGITUDINAL_TREND',
    name: 'R05 tarih sınırı: 366 gün önceki ölçüm pencere dışı',
    expectedSummary: 'R05 SKIPPED_INSUFFICIENT_DATA olmalı',
    input: makePatientInput('13', [
      { id: 'e1', parameter: 'eGFR', value: 90, unit: 'mL/min/1.73m2', date: '2024-05-31' },
      { id: 'e2', parameter: 'eGFR', value: 45, unit: 'mL/min/1.73m2', date: '2025-06-01' },
    ]),
    expectedActionableRules: [],
    verify: (res) => {
      const r05 = auditStatusOf(res, 'R05_EGFR_RAPID_DECLINE');
      return {
        passed: r05 === 'SKIPPED_INSUFFICIENT_DATA',
        actualSummary: `R05=${r05} (366 gün)`,
      };
    },
  },
  {
    id: 'BM-14',
    category: 'RULE_BOUNDARY',
    name: 'R06 üst sınır: Potasyum 5.5 mmol/L',
    expectedSummary: 'R06 CRITICAL tetiklenmeli',
    input: makePatientInput('14', [
      { id: 'k1', parameter: 'Potasyum', value: 5.5, unit: 'mmol/L', date: '2025-06-01' },
    ]),
    expectedActionableRules: ['R06_POTASSIUM_CRITICAL'],
    verify: (res) => {
      const r06 = auditStatusOf(res, 'R06_POTASSIUM_CRITICAL');
      return {
        passed: r06 === 'TRIGGERED',
        actualSummary: `R06=${r06}`,
      };
    },
  },
  {
    id: 'BM-15',
    category: 'RULE_BOUNDARY',
    name: 'R06 alt sınır: Potasyum 3.0 mEq/L',
    expectedSummary: 'mEq/L dönüşümü ile R06 CRITICAL tetiklenmeli',
    input: makePatientInput('15', [
      { id: 'k1', parameter: 'Potasyum', value: 3.0, unit: 'mEq/L', date: '2025-06-01' },
    ]),
    expectedActionableRules: ['R06_POTASSIUM_CRITICAL'],
    verify: (res) => {
      const r06 = auditStatusOf(res, 'R06_POTASSIUM_CRITICAL');
      return {
        passed: r06 === 'TRIGGERED' && res.dataQuality.convertedCount === 1,
        actualSummary: `R06=${r06}, converted=${res.dataQuality.convertedCount}`,
      };
    },
  },
  {
    id: 'BM-16',
    category: 'RULE_BOUNDARY',
    name: 'R06 güvenli aralık: Potasyum 5.4 mmol/L',
    expectedSummary: 'R06 tetiklenmemeli',
    input: makePatientInput('16', [
      { id: 'k1', parameter: 'Potasyum', value: 5.4, unit: 'mmol/L', date: '2025-06-01' },
    ]),
    expectedActionableRules: [],
    verify: (res) => {
      const r06 = auditStatusOf(res, 'R06_POTASSIUM_CRITICAL');
      return {
        passed: r06 === 'NOT_TRIGGERED',
        actualSummary: `R06=${r06}`,
      };
    },
  },
  {
    id: 'BM-17',
    category: 'UNIT_CONVERSION',
    name: 'SI → Konvansiyonel birim dönüşümü (Glukoz, Kreatinin, HbA1c, Hgb)',
    expectedSummary: '4/4 birim doğru formüllerle dönüştürülmeli ve LOINC atanmalı',
    input: makePatientInput('17', [
      { id: 'u1', parameter: 'Glukoz', value: 5.5, unit: 'mmol/L', date: '2025-06-01' },
      { id: 'u2', parameter: 'Kreatinin', value: 176.8, unit: 'umol/L', date: '2025-06-01' },
      { id: 'u3', parameter: 'HbA1c', value: 48, unit: 'mmol/mol', date: '2025-06-01' },
      { id: 'u4', parameter: 'Hemoglobin', value: 135, unit: 'g/L', date: '2025-06-01' },
    ]),
    expectedActionableRules: [],
    verify: (res) => {
      const glu = res.validObservations.find((o) => o.id === 'u1')?.value;
      const cr = res.validObservations.find((o) => o.id === 'u2')?.value;
      const a1c = res.validObservations.find((o) => o.id === 'u3')?.value;
      const hgb = res.validObservations.find((o) => o.id === 'u4')?.value;
      const ok =
        glu !== undefined &&
        glu !== null &&
        Math.abs(glu - 99.11) < 0.01 &&
        cr === 2 &&
        a1c !== undefined &&
        a1c !== null &&
        Math.abs(a1c - 6.542) < 0.001 &&
        hgb === 13.5 &&
        res.dataQuality.convertedCount === 4;
      return {
        passed: ok,
        actualSummary: `Glu=${glu}, Cr=${cr}, HbA1c=${a1c}, Hgb=${hgb}, converted=${res.dataQuality.convertedCount}`,
      };
    },
  },
  {
    id: 'BM-18',
    category: 'QUARANTINE_HYGIENE',
    name: 'Karantina: Potasyum 45 mmol/L ondalık hatası R06 tetiklememeli',
    expectedSummary: '1 karantina, FHIR dışında tutulmalı, R06 SKIPPED_INSUFFICIENT_DATA',
    input: makePatientInput('18', [
      { id: 'q1', parameter: 'Potasyum', value: 45, unit: 'mmol/L', date: '2025-06-01' },
    ]),
    expectedActionableRules: [],
    expectedQuarantinedCount: 1,
    verify: (res) => {
      const r06 = auditStatusOf(res, 'R06_POTASSIUM_CRITICAL');
      const inFhir = res.fhirBundle.entry.some(
        (e) => e.resource.resourceType === 'Observation' && e.resource.id === 'q1',
      );
      return {
        passed: res.dataQuality.quarantinedCount === 1 && !inFhir && r06 === 'SKIPPED_INSUFFICIENT_DATA',
        actualSummary: `quarantined=${res.dataQuality.quarantinedCount}, inFhir=${inFhir}, R06=${r06}`,
      };
    },
  },
  {
    id: 'BM-19',
    category: 'QUARANTINE_HYGIENE',
    name: 'Karantina: Çoklu fizyolojik sınır dışı değerler (eGFR 240, Glukoz 5, ALT -4)',
    expectedSummary: '3/3 ölçüm karantinaya alınmalı, 0 FHIR Observation üretilmeli',
    input: makePatientInput('19', [
      { id: 'q1', parameter: 'eGFR', value: 240, unit: 'mL/min/1.73m2', date: '2025-06-01' },
      { id: 'q2', parameter: 'Glukoz', value: 5, unit: 'mg/dL', date: '2025-06-01' },
      { id: 'q3', parameter: 'ALT', value: -4, unit: 'U/L', date: '2025-06-01' },
    ]),
    expectedActionableRules: [],
    expectedQuarantinedCount: 3,
    verify: (res) => {
      const fhirObsCount = res.fhirBundle.entry.filter(
        (e) => e.resource.resourceType === 'Observation',
      ).length;
      return {
        passed: res.dataQuality.quarantinedCount === 3 && fhirObsCount === 0,
        actualSummary: `quarantined=${res.dataQuality.quarantinedCount}, fhirObs=${fhirObsCount}`,
      };
    },
  },
  {
    id: 'BM-20',
    category: 'NOISE_SUPPRESSION',
    name: 'R07 bastırma: Diyabet ilacı yokken tek seferlik Glukoz 108 mg/dL',
    expectedSummary: '0 CRITICAL/WARNING, R07 SUPPRESSED',
    input: makePatientInput('20', [
      { id: 'g1', parameter: 'Glukoz', value: 108, unit: 'mg/dL', date: '2025-06-01' },
    ]),
    expectedActionableRules: [],
    verify: (res) => {
      const r07 = auditStatusOf(res, 'R07_NOISE_SUPPRESSION');
      return {
        passed: r07 === 'SUPPRESSED' && actionableRuleIds(res).length === 0,
        actualSummary: `R07=${r07}, actionable=${actionableRuleIds(res).length}`,
      };
    },
  },
  {
    id: 'BM-21',
    category: 'NOISE_SUPPRESSION',
    name: 'R07 bastırma: İzole ALT 46 U/L yüksekliği',
    expectedSummary: '0 CRITICAL/WARNING, R07 SUPPRESSED',
    input: makePatientInput('21', [
      { id: 'a1', parameter: 'ALT', value: 46, unit: 'U/L', date: '2025-06-01' },
    ]),
    expectedActionableRules: [],
    verify: (res) => {
      const r07 = auditStatusOf(res, 'R07_NOISE_SUPPRESSION');
      return {
        passed: r07 === 'SUPPRESSED' && actionableRuleIds(res).length === 0,
        actualSummary: `R07=${r07}, actionable=${actionableRuleIds(res).length}`,
      };
    },
  },
  {
    id: 'BM-22',
    category: 'NOISE_SUPPRESSION',
    name: 'R07 negatif: Aktif İnsülin kullanan hastada Glukoz 108 mg/dL bastırılmaz',
    expectedSummary: 'R07 NOT_TRIGGERED',
    input: makePatientInput(
      '22',
      [{ id: 'g1', parameter: 'Glukoz', value: 108, unit: 'mg/dL', date: '2025-06-01' }],
      [{ id: 'm1', name: 'İnsülin Glargin 20 IU', status: 'active' }],
    ),
    expectedActionableRules: [],
    verify: (res) => {
      const r07 = auditStatusOf(res, 'R07_NOISE_SUPPRESSION');
      return {
        passed: r07 === 'NOT_TRIGGERED',
        actualSummary: `R07=${r07}`,
      };
    },
  },
  {
    id: 'BM-23',
    category: 'MULTI_RULE',
    name: 'Çoklu kural: Metformin + İbuprofen + hızlı eGFR kaybı (48 → 27)',
    expectedSummary: 'R01 + R03 + R05 CRITICAL tetiklenmeli, 7 kurallı Audit Log',
    input: makePatientInput(
      '23',
      [
        { id: 'e1', parameter: 'eGFR', value: 48, unit: 'mL/min/1.73m2', date: '2025-01-10' },
        { id: 'e2', parameter: 'eGFR', value: 27, unit: 'mL/min/1.73m2', date: '2025-07-08' },
      ],
      [
        { id: 'm1', name: 'Metformin 1000 mg', status: 'active' },
        { id: 'm2', name: 'İbuprofen 600 mg', status: 'active' },
      ],
    ),
    expectedActionableRules: [
      'R01_METFORMIN_EGFR_CONTRA',
      'R03_NSAID_RENAL_RISK',
      'R05_EGFR_RAPID_DECLINE',
    ],
    verify: (res) => {
      const active = actionableRuleIds(res);
      const ok =
        active.length === 3 &&
        active.includes('R01_METFORMIN_EGFR_CONTRA') &&
        active.includes('R03_NSAID_RENAL_RISK') &&
        active.includes('R05_EGFR_RAPID_DECLINE') &&
        res.auditLog.length === 7;
      return {
        passed: ok,
        actualSummary: `triggered=[${active.join(', ')}], auditCount=${res.auditLog.length}`,
      };
    },
  },
  {
    id: 'BM-24',
    category: 'MULTI_RULE',
    name: 'Temiz kontrol hastası: Sıfır yanlış pozitif ve 7 kurallı denetim kaydı',
    expectedSummary: '0 uyarı, 0 karantina, 7 AuditEntry',
    input: makePatientInput(
      '24',
      [
        { id: 'e1', parameter: 'eGFR', value: 94, unit: 'mL/min/1.73m2', date: '2025-06-01' },
        { id: 'h1', parameter: 'Hemoglobin', value: 14.2, unit: 'g/dL', date: '2025-06-01' },
        { id: 'k1', parameter: 'Potasyum', value: 4.3, unit: 'mmol/L', date: '2025-06-01' },
        { id: 'g1', parameter: 'Glukoz', value: 91, unit: 'mg/dL', date: '2025-06-01' },
        { id: 'a1', parameter: 'ALT', value: 24, unit: 'U/L', date: '2025-06-01' },
      ],
      [{ id: 'm1', name: 'Ramipril 5 mg', status: 'active' }],
    ),
    expectedActionableRules: [],
    verify: (res) => {
      const ok =
        res.alerts.length === 0 &&
        res.dataQuality.quarantinedCount === 0 &&
        res.auditLog.length === 7;
      return {
        passed: ok,
        actualSummary: `alerts=${res.alerts.length}, quarantined=${res.dataQuality.quarantinedCount}, audit=${res.auditLog.length}`,
      };
    },
  },
];

export function runValidationBenchmark(): ValidationBenchmarkReport {
  const suiteStart = nowMs();
  const scenarios: BenchmarkScenarioResult[] = [];

  let passedCount = 0;
  let falsePositives = 0;
  let expectedQuarantinesTotal = 0;
  let caughtQuarantinesTotal = 0;

  for (const spec of BENCHMARK_SCENARIOS) {
    const start = nowMs();
    const result = analyzePatient(spec.input);
    const verification = spec.verify(result);
    const durationMs = roundTo(Math.max(0, nowMs() - start), 3);

    const expectedSet = new Set(spec.expectedActionableRules);
    for (const firedRule of actionableRuleIds(result)) {
      if (!expectedSet.has(firedRule)) {
        falsePositives += 1;
      }
    }

    if (spec.expectedQuarantinedCount && spec.expectedQuarantinedCount > 0) {
      expectedQuarantinesTotal += spec.expectedQuarantinedCount;
      caughtQuarantinesTotal += Math.min(
        result.dataQuality.quarantinedCount,
        spec.expectedQuarantinedCount,
      );
    }

    if (verification.passed) {
      passedCount += 1;
    }

    scenarios.push({
      id: spec.id,
      category: spec.category,
      name: spec.name,
      passed: verification.passed,
      expectedSummary: spec.expectedSummary,
      actualSummary: verification.actualSummary,
      durationMs,
    });
  }

  const total = scenarios.length;
  const failed = total - passedCount;
  const passRate = total > 0 ? roundTo((passedCount / total) * 100, 2) : 0;
  const quarantineCatchRate =
    expectedQuarantinesTotal > 0
      ? roundTo((caughtQuarantinesTotal / expectedQuarantinesTotal) * 100, 2)
      : 100;
  const totalDurationMs = roundTo(Math.max(0, nowMs() - suiteStart), 3);

  return {
    scenarios,
    summary: {
      total,
      passed: passedCount,
      failed,
      passRate,
      falsePositives,
      quarantineCatchRate,
      totalDurationMs,
    },
  };
}
