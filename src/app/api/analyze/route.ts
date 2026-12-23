import { DEMO_CASES } from '@/data/demoCases';
import {
  ALL_RULE_IDS,
  CLINICAL_DISCLAIMER,
  LAB_PARAMETER_SPECS,
  analyzePatient,
  patientInputSchema,
} from '@/engine';

const ENGINE_VERSION = '1.0.0';

function nowMs(): number {
  if (typeof globalThis.performance !== 'undefined' && typeof globalThis.performance.now === 'function') {
    return globalThis.performance.now();
  }
  return Date.now();
}

export async function GET(): Promise<Response> {
  const supportedLoincCodes = Object.values(LAB_PARAMETER_SPECS).map((spec) => ({
    parameter: spec.key,
    displayName: spec.displayName,
    loincCode: spec.loincCode,
    standardUnit: spec.standardUnit,
    quarantineRange: { min: spec.min, max: spec.max, unit: spec.standardUnit },
  }));

  return Response.json(
    {
      endpoint: '/api/analyze',
      engineVersion: ENGINE_VERSION,
      description:
        'LabRadar Deterministik Klinik Karar Destek (CDS) analiz uç noktası. Ham laboratuvar ve ilaç verilerini doğrular, birimleri dönüştürür, fizyolojik sınır dışı verileri karantinaya alır, HL7 FHIR R4 Bundle üretir ve R01–R07 kurallarını kanıtlı Audit Log ile değerlendirir.',
      disclaimer: CLINICAL_DISCLAIMER,
      methods: {
        GET: 'Uç nokta kullanım özeti, desteklenen LOINC kodları ve örnek POST gövdesi döner.',
        POST: 'PatientInput JSON gövdesini doğrular ve deterministik CDS analiz sonucunu döner.',
      },
      rules: [...ALL_RULE_IDS],
      supportedLoincCodes,
      samplePayload: DEMO_CASES[0].input,
    },
    { status: 200 },
  );
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        ok: false,
        error: 'INVALID_JSON',
        message: 'İstek gövdesi geçerli bir JSON belgesi olmalıdır.',
        fieldErrors: [],
      },
      { status: 400 },
    );
  }

  const parsed = patientInputSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors = parsed.error.issues.map((issue) => ({
      path: issue.path.length > 0 ? issue.path.join('.') : '$root',
      code: issue.code,
      message: issue.message,
    }));

    return Response.json(
      {
        ok: false,
        error: 'VALIDATION_ERROR',
        message: 'Girdi şeması doğrulaması başarısız oldu.',
        fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const start = nowMs();
    const result = analyzePatient(parsed.data);
    const durationMs = Math.round((Math.max(0, nowMs() - start) + Number.EPSILON) * 1000) / 1000;

    return Response.json(
      {
        ok: true,
        meta: {
          engineVersion: ENGINE_VERSION,
          processedAt: new Date().toISOString(),
          durationMs,
        },
        result,
      },
      { status: 200 },
    );
  } catch {
    return Response.json(
      {
        ok: false,
        error: 'INTERNAL_ANALYSIS_ERROR',
        message: 'Analiz sırasında beklenmeyen bir hata oluştu.',
      },
      { status: 500 },
    );
  }
}
