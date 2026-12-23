import { roundTo } from '../fhir/normalize';
import type {
  AlertSeverity,
  AuditStatus,
  ClinicalAlert,
  ComputedMetric,
  LabParameterKey,
  NormalizedMedication,
  NormalizedObservation,
  RuleId,
} from '../types';

export const CLINICAL_DISCLAIMER =
  'Tanı veya reçete niteliği taşımaz; klinik karar hekime aittir.';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const ALL_RULE_IDS: readonly RuleId[] = [
  'R01_METFORMIN_EGFR_CONTRA',
  'R02_METFORMIN_EGFR_REVIEW',
  'R03_NSAID_RENAL_RISK',
  'R04_HGB_SILENT_DROP',
  'R05_EGFR_RAPID_DECLINE',
  'R06_POTASSIUM_CRITICAL',
  'R07_NOISE_SUPPRESSION',
] as const;

export interface RuleEvaluationResult {
  ruleId: RuleId;
  status: AuditStatus;
  severity: AlertSeverity;
  guidelineRef: string;
  threshold: string;
  evidenceObservationIds: string[];
  computedMetric: ComputedMetric | null;
  reason: string;
  alert: ClinicalAlert | null;
}

interface ValidObservation extends NormalizedObservation {
  status: 'VALID';
  parameterKey: LabParameterKey;
  value: number;
  dateMs: number;
  effectiveDateTime: string;
}

const METFORMIN_KEYWORDS = [
  'metformin',
  'glucophage',
  'glukofen',
  'matofin',
  'diaformin',
  'glifor',
  'janumet',
  'eucreas',
  'galvus met',
  'synjardy',
  'xigduo',
  'komboglyze',
];

const NSAID_KEYWORDS = [
  'ibuprofen',
  'naproksen',
  'naproxen',
  'diklofenak',
  'diclofenac',
  'meloksikam',
  'meloxicam',
  'ketoprofen',
  'deksketoprofen',
  'dexketoprofen',
  'indometazin',
  'indomethacin',
  'selekoksib',
  'celecoxib',
  'etorikoksib',
  'etoricoxib',
  'flurbiprofen',
  'piroksikam',
  'piroxicam',
  'tenoksikam',
  'tenoxicam',
  'etodolak',
  'etodolac',
  'lornoksikam',
  'lornoxicam',
  'mefenamik',
  'mefenamic',
  'aseklofenak',
  'aceclofenac',
  'ketorolak',
  'ketorolac',
  'nimesulid',
  'nimesulide',
  'nsaid',
  'nsaii',
  'voltaren',
  'apranax',
  'arveles',
  'majezik',
  'brufen',
  'advil',
  'nurofen',
  'dolorex',
];

const DIABETES_MED_KEYWORDS = [
  ...METFORMIN_KEYWORDS,
  'insulin',
  'lantus',
  'novorapid',
  'humalog',
  'levemir',
  'tresiba',
  'toujeo',
  'apidra',
  'humulin',
  'novomix',
  'sulfonilure',
  'sulfonylurea',
  'gliklazid',
  'gliclazide',
  'glimepirid',
  'glimepiride',
  'glibenklamid',
  'glibenclamide',
  'glyburide',
  'glipizid',
  'glipizide',
  'diamicron',
  'amaryl',
  'sglt2',
  'empagliflozin',
  'dapagliflozin',
  'kanagliflozin',
  'canagliflozin',
  'ertugliflozin',
  'jardiance',
  'forxiga',
  'dpp4',
  'dpp-4',
  'sitagliptin',
  'vildagliptin',
  'linagliptin',
  'saksagliptin',
  'saxagliptin',
  'alogliptin',
  'januvia',
  'galvus',
  'trajenta',
  'glp1',
  'glp-1',
  'semaglutid',
  'semaglutide',
  'liraglutid',
  'liraglutide',
  'dulaglutid',
  'dulaglutide',
  'eksenatid',
  'exenatide',
  'tirzepatid',
  'tirzepatide',
  'ozempic',
  'victoza',
  'saxenda',
  'trulicity',
  'mounjaro',
  'pioglitazon',
  'pioglitazone',
  'repaglinid',
  'repaglinide',
  'nateglinid',
  'nateglinide',
  'akarboz',
  'acarbose',
];

function matchesAnyKeyword(normalizedName: string, keywords: string[]): boolean {
  return keywords.some((kw) => normalizedName.includes(kw));
}

function findActiveMedsByKeywords(
  medications: NormalizedMedication[],
  keywords: string[],
): NormalizedMedication[] {
  return medications.filter((m) => m.isActive && matchesAnyKeyword(m.normalizedName, keywords));
}

function getValidObservationsByParameter(
  observations: NormalizedObservation[],
  key: LabParameterKey,
): ValidObservation[] {
  return observations
    .filter(
      (obs): obs is ValidObservation =>
        obs.status === 'VALID' &&
        obs.parameterKey === key &&
        obs.value !== null &&
        obs.dateMs !== null &&
        obs.effectiveDateTime !== null,
    )
    .sort((a, b) => a.dateMs - b.dateMs);
}

function evaluateR01(
  egfrList: ValidObservation[],
  activeMetformin: NormalizedMedication[],
): RuleEvaluationResult {
  const ruleId: RuleId = 'R01_METFORMIN_EGFR_CONTRA';
  const severity: AlertSeverity = 'CRITICAL';
  const guidelineRef = 'KDIGO 2024';
  const threshold = 'Aktif Metformin + en güncel eGFR < 30 mL/min/1.73m2';

  if (activeMetformin.length === 0) {
    return {
      ruleId,
      status: 'NOT_TRIGGERED',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Aktif ilaç listesinde Metformin bulunmamaktadır.',
      alert: null,
    };
  }

  const latestEgfr = egfrList.at(-1);
  if (!latestEgfr) {
    return {
      ruleId,
      status: 'SKIPPED_INSUFFICIENT_DATA',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Aktif Metformin mevcut ancak değerlendirilebilecek geçerli eGFR ölçümü yok.',
      alert: null,
    };
  }

  const metric: ComputedMetric = {
    label: 'En güncel eGFR',
    value: latestEgfr.value,
    unit: 'mL/min/1.73m2',
    details: {
      medications: activeMetformin.map((m) => m.name).join(', '),
      observationDate: latestEgfr.effectiveDateTime,
    },
  };

  if (latestEgfr.value < 30) {
    const medNames = activeMetformin.map((m) => m.name).join(', ');
    const alert: ClinicalAlert = {
      ruleId,
      severity,
      title: 'Metformin + Kritik Düşük eGFR (< 30) Kılavuz Çakışması',
      summary: `Aktif ilaç listesinde Metformin (${medNames}) bulunurken en güncel geçerli eGFR değeri ${latestEgfr.value} mL/min/1.73m2 (${latestEgfr.effectiveDateTime}) olarak ölçülmüştür. KDIGO 2024 kılavuz eşiği (< 30) aşılmıştır.`,
      guidelineRef,
      evidenceObservationIds: [latestEgfr.id],
      computedMetric: metric,
      disclaimer: CLINICAL_DISCLAIMER,
    };

    return {
      ruleId,
      status: 'TRIGGERED',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [latestEgfr.id],
      computedMetric: metric,
      reason: `Aktif Metformin varlığında eGFR (${latestEgfr.value}) < 30 eşiğinin altındadır.`,
      alert,
    };
  }

  return {
    ruleId,
    status: 'NOT_TRIGGERED',
    severity,
    guidelineRef,
    threshold,
    evidenceObservationIds: [latestEgfr.id],
    computedMetric: metric,
    reason: `En güncel eGFR (${latestEgfr.value} mL/min/1.73m2) >= 30 olduğu için kural tetiklenmedi.`,
    alert: null,
  };
}

function evaluateR02(
  egfrList: ValidObservation[],
  activeMetformin: NormalizedMedication[],
): RuleEvaluationResult {
  const ruleId: RuleId = 'R02_METFORMIN_EGFR_REVIEW';
  const severity: AlertSeverity = 'WARNING';
  const guidelineRef = 'KDIGO 2024';
  const threshold = 'Aktif Metformin + en güncel 30 <= eGFR <= 44 mL/min/1.73m2';

  if (activeMetformin.length === 0) {
    return {
      ruleId,
      status: 'NOT_TRIGGERED',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Aktif ilaç listesinde Metformin bulunmamaktadır.',
      alert: null,
    };
  }

  const latestEgfr = egfrList.at(-1);
  if (!latestEgfr) {
    return {
      ruleId,
      status: 'SKIPPED_INSUFFICIENT_DATA',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Aktif Metformin mevcut ancak değerlendirilebilecek geçerli eGFR ölçümü yok.',
      alert: null,
    };
  }

  const metric: ComputedMetric = {
    label: 'En güncel eGFR',
    value: latestEgfr.value,
    unit: 'mL/min/1.73m2',
    details: {
      medications: activeMetformin.map((m) => m.name).join(', '),
      observationDate: latestEgfr.effectiveDateTime,
    },
  };

  if (latestEgfr.value >= 30 && latestEgfr.value <= 44) {
    const medNames = activeMetformin.map((m) => m.name).join(', ');
    const alert: ClinicalAlert = {
      ruleId,
      severity,
      title: 'Metformin + Orta Düşük eGFR (30–44) Gözden Geçirme Uyarısı',
      summary: `Aktif ilaç listesinde Metformin (${medNames}) bulunurken en güncel geçerli eGFR değeri ${latestEgfr.value} mL/min/1.73m2 (${latestEgfr.effectiveDateTime}) olarak ölçülmüştür. KDIGO 2024 kılavuzu doğrultusunda renal fonksiyon ve doz uyumu gözden geçirilmelidir.`,
      guidelineRef,
      evidenceObservationIds: [latestEgfr.id],
      computedMetric: metric,
      disclaimer: CLINICAL_DISCLAIMER,
    };

    return {
      ruleId,
      status: 'TRIGGERED',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [latestEgfr.id],
      computedMetric: metric,
      reason: `Aktif Metformin varlığında eGFR (${latestEgfr.value}) 30–44 aralığındadır.`,
      alert,
    };
  }

  return {
    ruleId,
    status: 'NOT_TRIGGERED',
    severity,
    guidelineRef,
    threshold,
    evidenceObservationIds: [latestEgfr.id],
    computedMetric: metric,
    reason: `En güncel eGFR (${latestEgfr.value} mL/min/1.73m2) 30–44 aralığı dışındadır.`,
    alert: null,
  };
}

function evaluateR03(
  egfrList: ValidObservation[],
  activeNsaids: NormalizedMedication[],
): RuleEvaluationResult {
  const ruleId: RuleId = 'R03_NSAID_RENAL_RISK';
  const severity: AlertSeverity = 'CRITICAL';
  const guidelineRef = 'KDIGO 2024';
  const threshold = 'Aktif NSAID + en güncel eGFR < 45 mL/min/1.73m2';

  if (activeNsaids.length === 0) {
    return {
      ruleId,
      status: 'NOT_TRIGGERED',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Aktif ilaç listesinde NSAID bulunmamaktadır.',
      alert: null,
    };
  }

  const latestEgfr = egfrList.at(-1);
  if (!latestEgfr) {
    return {
      ruleId,
      status: 'SKIPPED_INSUFFICIENT_DATA',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Aktif NSAID mevcut ancak değerlendirilebilecek geçerli eGFR ölçümü yok.',
      alert: null,
    };
  }

  const metric: ComputedMetric = {
    label: 'En güncel eGFR',
    value: latestEgfr.value,
    unit: 'mL/min/1.73m2',
    details: {
      medications: activeNsaids.map((m) => m.name).join(', '),
      observationDate: latestEgfr.effectiveDateTime,
    },
  };

  if (latestEgfr.value < 45) {
    const medNames = activeNsaids.map((m) => m.name).join(', ');
    const alert: ClinicalAlert = {
      ruleId,
      severity,
      title: 'NSAID + Düşük eGFR (< 45) Renal Risk Uyarısı',
      summary: `Aktif ilaç listesinde NSAID (${medNames}) bulunurken en güncel geçerli eGFR değeri ${latestEgfr.value} mL/min/1.73m2 (${latestEgfr.effectiveDateTime}) olarak ölçülmüştür. KDIGO 2024 kılavuz eşiği (< 45) altında nefrotoksisite riski bildirilmektedir.`,
      guidelineRef,
      evidenceObservationIds: [latestEgfr.id],
      computedMetric: metric,
      disclaimer: CLINICAL_DISCLAIMER,
    };

    return {
      ruleId,
      status: 'TRIGGERED',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [latestEgfr.id],
      computedMetric: metric,
      reason: `Aktif NSAID (${medNames}) varlığında eGFR (${latestEgfr.value}) < 45 eşiğinin altındadır.`,
      alert,
    };
  }

  return {
    ruleId,
    status: 'NOT_TRIGGERED',
    severity,
    guidelineRef,
    threshold,
    evidenceObservationIds: [latestEgfr.id],
    computedMetric: metric,
    reason: `En güncel eGFR (${latestEgfr.value} mL/min/1.73m2) >= 45 olduğu için kural tetiklenmedi.`,
    alert: null,
  };
}

function evaluateR04(hgbList: ValidObservation[]): RuleEvaluationResult {
  const ruleId: RuleId = 'R04_HGB_SILENT_DROP';
  const severity: AlertSeverity = 'WARNING';
  const guidelineRef = 'Klinik Trend / Anemi İzlem Kılavuzu';
  const threshold = '180 gün içinde en yüksek Hgb ile en güncel Hgb arasında >= 2.0 g/dL düşüş';

  const latestHgb = hgbList.at(-1);
  if (!latestHgb) {
    return {
      ruleId,
      status: 'SKIPPED_INSUFFICIENT_DATA',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Geçerli Hemoglobin ölçümü bulunmadığından trend analizi yapılamadı.',
      alert: null,
    };
  }

  const windowStartMs = latestHgb.dateMs - 180 * MS_PER_DAY;
  const windowObs = hgbList.filter(
    (obs) => obs.dateMs >= windowStartMs && obs.dateMs <= latestHgb.dateMs,
  );

  if (windowObs.length < 2) {
    return {
      ruleId,
      status: 'SKIPPED_INSUFFICIENT_DATA',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [latestHgb.id],
      computedMetric: null,
      reason:
        'En güncel Hemoglobin tarihinden geriye 180 gün içinde en az 2 geçerli ölçüm bulunmamaktadır.',
      alert: null,
    };
  }

  let peakHgb = windowObs[0];
  for (const obs of windowObs) {
    if (obs.value > peakHgb.value) {
      peakHgb = obs;
    }
  }

  const drop = roundTo(peakHgb.value - latestHgb.value, 4);
  const daysSpan = roundTo((latestHgb.dateMs - peakHgb.dateMs) / MS_PER_DAY, 2);
  const evidenceIds = peakHgb.id === latestHgb.id ? [latestHgb.id] : [peakHgb.id, latestHgb.id];

  const metric: ComputedMetric = {
    label: '180 günlük Hemoglobin düşüşü',
    value: drop,
    unit: 'g/dL',
    details: {
      peakValue: peakHgb.value,
      peakDate: peakHgb.effectiveDateTime,
      latestValue: latestHgb.value,
      latestDate: latestHgb.effectiveDateTime,
      daysBetween: daysSpan,
    },
  };

  if (drop >= 2.0) {
    const alert: ClinicalAlert = {
      ruleId,
      severity,
      title: 'Sessiz Hemoglobin Düşüşü (>= 2.0 g/dL / 180 Gün)',
      summary: `Son 180 gün içinde Hemoglobin değeri ${peakHgb.value} g/dL (${peakHgb.effectiveDateTime}) düzeyinden ${latestHgb.value} g/dL (${latestHgb.effectiveDateTime}) düzeyine ${drop} g/dL gerilemiştir. Güncel değer referans aralığında olsa dahi klinik trend değerlendirmesi önerilir.`,
      guidelineRef,
      evidenceObservationIds: evidenceIds,
      computedMetric: metric,
      disclaimer: CLINICAL_DISCLAIMER,
    };

    return {
      ruleId,
      status: 'TRIGGERED',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: evidenceIds,
      computedMetric: metric,
      reason: `180 günlük pencerede tepe değerden (${peakHgb.value}) son değere (${latestHgb.value}) düşüş ${drop} g/dL >= 2.0 g/dL.`,
      alert,
    };
  }

  return {
    ruleId,
    status: 'NOT_TRIGGERED',
    severity,
    guidelineRef,
    threshold,
    evidenceObservationIds: evidenceIds,
    computedMetric: metric,
    reason: `180 günlük pencerede Hemoglobin düşüşü (${drop} g/dL) < 2.0 g/dL eşiğinin altındadır.`,
    alert: null,
  };
}

function evaluateR05(egfrList: ValidObservation[]): RuleEvaluationResult {
  const ruleId: RuleId = 'R05_EGFR_RAPID_DECLINE';
  const severity: AlertSeverity = 'CRITICAL';
  const guidelineRef = 'KDIGO 2024';
  const threshold = '365 gün içinde en eski eGFR değerinden en güncel eGFR değerine >= %25 düşüş';

  const latestEgfr = egfrList.at(-1);
  if (!latestEgfr) {
    return {
      ruleId,
      status: 'SKIPPED_INSUFFICIENT_DATA',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Geçerli eGFR ölçümü bulunmadığından yıllık trend analizi yapılamadı.',
      alert: null,
    };
  }

  const windowStartMs = latestEgfr.dateMs - 365 * MS_PER_DAY;
  const windowObs = egfrList.filter(
    (obs) => obs.dateMs >= windowStartMs && obs.dateMs <= latestEgfr.dateMs,
  );

  if (windowObs.length < 2) {
    return {
      ruleId,
      status: 'SKIPPED_INSUFFICIENT_DATA',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [latestEgfr.id],
      computedMetric: null,
      reason:
        'En güncel eGFR tarihinden geriye 365 gün içinde en az 2 geçerli ölçüm bulunmamaktadır.',
      alert: null,
    };
  }

  const oldestInWindow = windowObs[0];
  const declinePercent = roundTo(
    ((oldestInWindow.value - latestEgfr.value) / oldestInWindow.value) * 100,
    4,
  );
  const daysSpan = roundTo((latestEgfr.dateMs - oldestInWindow.dateMs) / MS_PER_DAY, 2);
  const evidenceIds = [oldestInWindow.id, latestEgfr.id];

  const metric: ComputedMetric = {
    label: '365 günlük eGFR yüzde düşüşü',
    value: declinePercent,
    unit: '%',
    details: {
      oldestValue: oldestInWindow.value,
      oldestDate: oldestInWindow.effectiveDateTime,
      latestValue: latestEgfr.value,
      latestDate: latestEgfr.effectiveDateTime,
      daysBetween: daysSpan,
    },
  };

  if (declinePercent >= 25) {
    const alert: ClinicalAlert = {
      ruleId,
      severity,
      title: 'Hızlı eGFR Kaybı (>= %25 / 365 Gün)',
      summary: `Son 365 gün içinde eGFR değeri ${oldestInWindow.value} mL/min/1.73m2 (${oldestInWindow.effectiveDateTime}) düzeyinden ${latestEgfr.value} mL/min/1.73m2 (${latestEgfr.effectiveDateTime}) düzeyine %${declinePercent} oranında gerilemiştir (KDIGO 2024 hızlı progresyon eşiği >= %25).`,
      guidelineRef,
      evidenceObservationIds: evidenceIds,
      computedMetric: metric,
      disclaimer: CLINICAL_DISCLAIMER,
    };

    return {
      ruleId,
      status: 'TRIGGERED',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: evidenceIds,
      computedMetric: metric,
      reason: `365 günlük pencerede eGFR düşüş oranı (%${declinePercent}) >= %25 eşiğindedir.`,
      alert,
    };
  }

  return {
    ruleId,
    status: 'NOT_TRIGGERED',
    severity,
    guidelineRef,
    threshold,
    evidenceObservationIds: evidenceIds,
    computedMetric: metric,
    reason: `365 günlük pencerede eGFR düşüş oranı (%${declinePercent}) < %25 eşiğinin altındadır.`,
    alert: null,
  };
}

function evaluateR06(potassiumList: ValidObservation[]): RuleEvaluationResult {
  const ruleId: RuleId = 'R06_POTASSIUM_CRITICAL';
  const severity: AlertSeverity = 'CRITICAL';
  const guidelineRef = 'KDIGO 2024 / Kritik Elektrolit Eşiği';
  const threshold = 'En güncel Potasyum >= 5.5 mmol/L veya <= 3.0 mmol/L';

  const latestK = potassiumList.at(-1);
  if (!latestK) {
    return {
      ruleId,
      status: 'SKIPPED_INSUFFICIENT_DATA',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Değerlendirilebilecek geçerli Potasyum (K+) ölçümü bulunmamaktadır.',
      alert: null,
    };
  }

  const metric: ComputedMetric = {
    label: 'En güncel Potasyum (K+)',
    value: latestK.value,
    unit: 'mmol/L',
    details: {
      observationDate: latestK.effectiveDateTime,
    },
  };

  if (latestK.value >= 5.5 || latestK.value <= 3.0) {
    const direction =
      latestK.value >= 5.5 ? 'kritik yükseklik (>= 5.5 mmol/L)' : 'kritik düşüklük (<= 3.0 mmol/L)';
    const alert: ClinicalAlert = {
      ruleId,
      severity,
      title: `Kritik Potasyum (K+) Eşik Sapması (${latestK.value} mmol/L)`,
      summary: `En güncel geçerli Potasyum değeri ${latestK.value} mmol/L (${latestK.effectiveDateTime}) ile ${direction} eşiğindedir. Acil klinik doğrulama ve değerlendirme önerilir.`,
      guidelineRef,
      evidenceObservationIds: [latestK.id],
      computedMetric: metric,
      disclaimer: CLINICAL_DISCLAIMER,
    };

    return {
      ruleId,
      status: 'TRIGGERED',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [latestK.id],
      computedMetric: metric,
      reason: `En güncel Potasyum (${latestK.value} mmol/L) kritik eşik (${direction}) sınırındadır.`,
      alert,
    };
  }

  return {
    ruleId,
    status: 'NOT_TRIGGERED',
    severity,
    guidelineRef,
    threshold,
    evidenceObservationIds: [latestK.id],
    computedMetric: metric,
    reason: `En güncel Potasyum (${latestK.value} mmol/L) kritik eşikler (<= 3.0 veya >= 5.5) dışındadır.`,
    alert: null,
  };
}

function evaluateR07(
  glucoseList: ValidObservation[],
  altList: ValidObservation[],
  activeDiabetesMeds: NormalizedMedication[],
): RuleEvaluationResult {
  const ruleId: RuleId = 'R07_NOISE_SUPPRESSION';
  const severity: AlertSeverity = 'SUPPRESSED';
  const guidelineRef = 'Alarm Yorgunluğu Önleme Protokolü';
  const threshold =
    'Diyabet ilacı yokken tek seferlik 101–115 mg/dL glukoz veya 41–55 U/L izole ALT yüksekliği';

  const latestGlucose = glucoseList.at(-1);
  const latestAlt = altList.at(-1);

  if (!latestGlucose && !latestAlt) {
    return {
      ruleId,
      status: 'SKIPPED_INSUFFICIENT_DATA',
      severity,
      guidelineRef,
      threshold,
      evidenceObservationIds: [],
      computedMetric: null,
      reason: 'Bastırma değerlendirmesi için geçerli Glukoz veya ALT ölçümü bulunmamaktadır.',
      alert: null,
    };
  }

  const hasActiveDiabetesMed = activeDiabetesMeds.length > 0;

  const elevatedGlucoseReadings = glucoseList.filter((obs) => obs.value > 100);
  const isSingleMildGlucose =
    !hasActiveDiabetesMed &&
    latestGlucose !== undefined &&
    latestGlucose.value >= 101 &&
    latestGlucose.value <= 115 &&
    elevatedGlucoseReadings.length === 1;

  const elevatedAltReadings = altList.filter((obs) => obs.value > 40);
  const isIsolatedMildAlt =
    latestAlt !== undefined &&
    latestAlt.value >= 41 &&
    latestAlt.value <= 55 &&
    elevatedAltReadings.length === 1;

  if (isSingleMildGlucose || isIsolatedMildAlt) {
    const evidenceIds: string[] = [];
    const parts: string[] = [];
    const details: Record<string, number | string | boolean | null> = {
      hasActiveDiabetesMed,
    };

    if (isSingleMildGlucose && latestGlucose) {
      evidenceIds.push(latestGlucose.id);
      parts.push(`tek seferlik sınırda glukoz (${latestGlucose.value} mg/dL)`);
      details.glucoseValue = latestGlucose.value;
      details.glucoseDate = latestGlucose.effectiveDateTime;
    }

    if (isIsolatedMildAlt && latestAlt) {
      evidenceIds.push(latestAlt.id);
      parts.push(`izole hafif ALT yüksekliği (${latestAlt.value} U/L)`);
      details.altValue = latestAlt.value;
      details.altDate = latestAlt.effectiveDateTime;
    }

    const metric: ComputedMetric = {
      label: 'Bastırılan sınırda bulgu',
      value: parts.join(' ve '),
      details,
    };

    const alert: ClinicalAlert = {
      ruleId,
      severity: 'SUPPRESSED',
      title: 'Düşük Klinik Riskli Sınırda Bulgu Bastırıldı',
      summary: `Alarm yorgunluğunu önlemek amacıyla ${parts.join(' ve ')} için CRITICAL/WARNING uyarısı üretilmemiş; bulgu yalnızca denetim kaydına SUPPRESSED olarak işlenmiştir.`,
      guidelineRef,
      evidenceObservationIds: evidenceIds,
      computedMetric: metric,
      disclaimer: CLINICAL_DISCLAIMER,
    };

    return {
      ruleId,
      status: 'SUPPRESSED',
      severity: 'SUPPRESSED',
      guidelineRef,
      threshold,
      evidenceObservationIds: evidenceIds,
      computedMetric: metric,
      reason: `Alarm yorgunluğunu önleme kapsamında ${parts.join(' ve ')} bastırıldı.`,
      alert,
    };
  }

  const inspectedIds = [latestGlucose?.id, latestAlt?.id].filter(
    (id): id is string => id !== undefined,
  );
  const metric: ComputedMetric = {
    label: 'Glukoz / ALT kontrolü',
    value: [
      latestGlucose ? `Glukoz=${latestGlucose.value} mg/dL` : null,
      latestAlt ? `ALT=${latestAlt.value} U/L` : null,
    ]
      .filter(Boolean)
      .join(', '),
    details: {
      hasActiveDiabetesMed,
      elevatedGlucoseCount: elevatedGlucoseReadings.length,
      elevatedAltCount: elevatedAltReadings.length,
    },
  };

  return {
    ruleId,
    status: 'NOT_TRIGGERED',
    severity,
    guidelineRef,
    threshold,
    evidenceObservationIds: inspectedIds,
    computedMetric: metric,
    reason: 'Bastırma kriterlerine uyan tek seferlik sınırda Glukoz (101–115) veya izole ALT (41–55) bulgusu yok.',
    alert: null,
  };
}

export function evaluateClinicalRules(
  observations: NormalizedObservation[],
  medications: NormalizedMedication[],
): RuleEvaluationResult[] {
  // Defense-in-depth: extract strictly VALID observations grouped by parameter.
  const egfrList = getValidObservationsByParameter(observations, 'egfr');
  const hgbList = getValidObservationsByParameter(observations, 'hemoglobin');
  const potassiumList = getValidObservationsByParameter(observations, 'potassium');
  const glucoseList = getValidObservationsByParameter(observations, 'glucose');
  const altList = getValidObservationsByParameter(observations, 'alt');

  const activeMetformin = findActiveMedsByKeywords(medications, METFORMIN_KEYWORDS);
  const activeNsaids = findActiveMedsByKeywords(medications, NSAID_KEYWORDS);
  const activeDiabetesMeds = findActiveMedsByKeywords(medications, DIABETES_MED_KEYWORDS);

  return [
    evaluateR01(egfrList, activeMetformin),
    evaluateR02(egfrList, activeMetformin),
    evaluateR03(egfrList, activeNsaids),
    evaluateR04(hgbList),
    evaluateR05(egfrList),
    evaluateR06(potassiumList),
    evaluateR07(glucoseList, altList, activeDiabetesMeds),
  ];
}
