import { describe, expect, it } from 'vitest';
import { GET as getAnalyzeInfo, POST as postAnalyze } from '../../app/api/analyze/route';
import { GET as getBenchmark } from '../../app/api/benchmark/route';
import { DEMO_CASES, getDemoCaseById } from '../../data/demoCases';
import {
  ALL_RULE_IDS,
  CLINICAL_DISCLAIMER,
  analyzePatient,
  parseLabCsv,
  runValidationBenchmark,
} from '../index';

describe('Faz 2 — 4 Sentetik Demo Vakası Doğrulaması', () => {
  it('1. 4 demo vakasının tamamı zorunlu üstveri alanlarını eksiksiz taşır', () => {
    expect(DEMO_CASES).toHaveLength(4);
    expect(DEMO_CASES.map((c) => c.id)).toEqual([
      'case-1-renal-drug',
      'case-2-silent-trend',
      'case-3-dirty-units',
      'case-4-alert-fatigue',
    ]);

    for (const demo of DEMO_CASES) {
      expect(demo.title.length).toBeGreaterThan(0);
      expect(demo.shortBadge.length).toBeGreaterThan(0);
      expect(demo.clinicalStory.length).toBeGreaterThan(0);
      expect(demo.engineeringHighlight.length).toBeGreaterThan(0);
      expect(demo.expectedOutcomeSummary.length).toBeGreaterThan(0);
      expect(demo.input.patient.id).toBeTruthy();
      expect(demo.input.observations.length).toBeGreaterThan(0);
    }
  });

  it('2. case-1-renal-drug: Metformin + İbuprofen + eGFR 48->27 için R01 + R03 + R05 CRITICAL tetiklenir', () => {
    const demo = getDemoCaseById('case-1-renal-drug')!;
    const result = analyzePatient(demo.input);

    expect(result.dataQuality.quarantinedCount).toBe(0);
    expect(result.alerts.map((a) => a.ruleId)).toEqual([
      'R01_METFORMIN_EGFR_CONTRA',
      'R03_NSAID_RENAL_RISK',
      'R05_EGFR_RAPID_DECLINE',
    ]);
    expect(result.alerts.every((a) => a.severity === 'CRITICAL')).toBe(true);
    expect(result.auditLog).toHaveLength(7);
  });

  it('3. case-2-silent-trend: Erkek referans aralığında normal görünen Hgb 13.8 g/dL (16.2->14.9->13.8) için yalnız R04 WARNING tetiklenir, CRITICAL yok', () => {
    const demo = getDemoCaseById('case-2-silent-trend')!;
    const result = analyzePatient(demo.input);

    expect(result.dataQuality.quarantinedCount).toBe(0);
    expect(result.alerts.filter((a) => a.severity === 'CRITICAL')).toHaveLength(0);
    expect(result.alerts).toHaveLength(1);
    expect(result.alerts[0].ruleId).toBe('R04_HGB_SILENT_DROP');
    expect(result.alerts[0].severity).toBe('WARNING');
    expect(result.alerts[0].computedMetric.value).toBeCloseTo(2.4, 2);
  });

  it('4. case-3-dirty-units: SI birimleri dönüşür, Potasyum=45 karantinaya alınır (R06 tetiklenmez), yalnız R02 WARNING tetiklenir', () => {
    const demo = getDemoCaseById('case-3-dirty-units')!;
    const result = analyzePatient(demo.input);

    expect(result.dataQuality.convertedCount).toBe(3);
    expect(result.dataQuality.quarantinedCount).toBe(1);
    expect(result.quarantinedObservations[0].rawValue).toBe(45);

    // Quarantined potassium must NOT enter FHIR Bundle or trigger R06
    expect(
      result.fhirBundle.entry.some(
        (e) =>
          e.resource.resourceType === 'Observation' &&
          e.resource.id === result.quarantinedObservations[0].id,
      ),
    ).toBe(false);
    const r06Audit = result.auditLog.find((a) => a.ruleId === 'R06_POTASSIUM_CRITICAL');
    expect(r06Audit?.status).toBe('SKIPPED_INSUFFICIENT_DATA');

    // Only R02 WARNING triggers
    expect(result.alerts.filter((a) => a.severity === 'CRITICAL')).toHaveLength(0);
    expect(result.alerts).toHaveLength(1);
    expect(result.alerts[0].ruleId).toBe('R02_METFORMIN_EGFR_REVIEW');
    expect(result.alerts[0].severity).toBe('WARNING');

    // Verify converted values
    const glu = result.validObservations.find((o) => o.parameterKey === 'glucose');
    const cr = result.validObservations.find((o) => o.parameterKey === 'creatinine');
    const a1c = result.validObservations.find((o) => o.parameterKey === 'hba1c');
    expect(glu?.value).toBeCloseTo(225.25, 2);
    expect(cr?.value).toBeCloseTo(1.6968, 3);
    expect(a1c?.value).toBeCloseTo(8.006, 3);
  });

  it('5. case-4-alert-fatigue: 0 CRITICAL, 0 WARNING; R07 Audit Log içinde SUPPRESSED olarak kayıtlı', () => {
    const demo = getDemoCaseById('case-4-alert-fatigue')!;
    const result = analyzePatient(demo.input);

    expect(result.dataQuality.quarantinedCount).toBe(0);
    expect(result.alerts.filter((a) => a.severity === 'CRITICAL' || a.severity === 'WARNING')).toHaveLength(0);

    const r07Audit = result.auditLog.find((a) => a.ruleId === 'R07_NOISE_SUPPRESSION');
    expect(r07Audit?.status).toBe('SUPPRESSED');
    expect(r07Audit?.evidenceObservationIds).toEqual(['obs-401', 'obs-402']);
  });
});

describe('Faz 2 — parseLabCsv (Virgül, Noktalı Virgül, Türkçe Ondalık ve Bozuk Satırlar)', () => {
  it('6. Virgül ayraçlı ve başlıklı CSV metnini hatasız ayrıştırır', () => {
    const csv = [
      'parameter,value,unit,date',
      'eGFR,42,mL/min/1.73m2,2025-06-01',
      'Kreatinin,150,umol/L,2025-06-01',
      'Hemoglobin,13.4,g/dL,2025-06-01',
    ].join('\n');

    const { observations, parseErrors } = parseLabCsv(csv);

    expect(parseErrors).toHaveLength(0);
    expect(observations).toHaveLength(3);
    expect(observations[0]).toMatchObject({
      parameter: 'eGFR',
      value: 42,
      unit: 'mL/min/1.73m2',
      date: '2025-06-01',
    });
    expect(observations[2].value).toBe(13.4);
  });

  it('7. Başlık satırı olmayan CSV metninde ilk satırı veri olarak işler', () => {
    const csv = 'Potasyum,5.6,mmol/L,2025-07-01\nALT,28,U/L,2025-07-01';
    const { observations, parseErrors } = parseLabCsv(csv);

    expect(parseErrors).toHaveLength(0);
    expect(observations).toHaveLength(2);
    expect(observations[0].value).toBe(5.6);
  });

  it('8. Noktalı virgül ayraçlı CSV içinde Türkçe ondalık virgülünü (4,5 -> 4.5) doğru çevirir', () => {
    const csv = [
      'Parametre;Değer;Birim;Tarih',
      'Potasyum;4,5;mmol/L;2025-06-10',
      'Hemoglobin;12,4;g/dL;2025-06-10',
      'Glukoz;5,5;mmol/L;2025-06-10',
    ].join('\r\n');

    const { observations, parseErrors } = parseLabCsv(csv);

    expect(parseErrors).toHaveLength(0);
    expect(observations).toHaveLength(3);
    expect(observations[0].value).toBe(4.5);
    expect(observations[1].value).toBe(12.4);
    expect(observations[2].value).toBe(5.5);
  });

  it('9. Bozuk satırları çökmeden parseErrors içine raporlar ve geçerli satırları korur', () => {
    const csv = [
      'parameter,value,unit,date',
      'eGFR,55,mL/min/1.73m2,2025-06-01',
      'EksikSutun,12',
      'Potasyum,abc,mmol/L,2025-06-01',
      'ALT,32,U/L,2025-02-30',
      '"KapatilmamisTirnak,14,g/dL,2025-06-01',
      'Hemoglobin,14.1,g/dL,2025-06-01',
    ].join('\n');

    const { observations, parseErrors } = parseLabCsv(csv);

    expect(observations).toHaveLength(2);
    expect(observations.map((o) => o.parameter)).toEqual(['eGFR', 'Hemoglobin']);
    expect(parseErrors).toHaveLength(4);
    expect(parseErrors[0]).toContain('Satır 3');
    expect(parseErrors[1]).toContain('Satır 4');
    expect(parseErrors[2]).toContain('Satır 5');
    expect(parseErrors[3]).toContain('Satır 6');
  });

  it('10. Boş veya yalnızca boşluk içeren CSV için çökmeden boş sonuç döner', () => {
    expect(parseLabCsv('')).toEqual({ observations: [], parseErrors: [] });
    expect(parseLabCsv('   \n  \r\n ')).toEqual({ observations: [], parseErrors: [] });
  });
});

describe('Faz 2 — runValidationBenchmark Canlı Doğrulama Paketi', () => {
  it('11. En az 20 senaryoyu canlı çalıştırır ve %100 başarı (failed=0, falsePositives=0) üretir', () => {
    const report = runValidationBenchmark();

    expect(report.scenarios.length).toBeGreaterThanOrEqual(20);
    expect(report.summary.total).toBe(report.scenarios.length);
    expect(report.summary.passed).toBe(report.summary.total);
    expect(report.summary.failed).toBe(0);
    expect(report.summary.passRate).toBe(100);
    expect(report.summary.falsePositives).toBe(0);
    expect(report.summary.quarantineCatchRate).toBe(100);
    expect(report.summary.totalDurationMs).toBeGreaterThanOrEqual(0);

    for (const scenario of report.scenarios) {
      expect(scenario.passed).toBe(true);
      expect(scenario.id).toBeTruthy();
      expect(scenario.category).toBeTruthy();
      expect(scenario.name).toBeTruthy();
      expect(scenario.expectedSummary).toBeTruthy();
      expect(scenario.actualSummary).toBeTruthy();
      expect(scenario.durationMs).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('Faz 2 — API Route Handler Testleri (/api/analyze ve /api/benchmark)', () => {
  it('12. GET /api/analyze kullanım özetini, 7 LOINC kodunu ve örnek POST payloadını HTTP 200 ile döner', async () => {
    const response = await getAnalyzeInfo();
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.endpoint).toBe('/api/analyze');
    expect(data.engineVersion).toBe('1.0.0');
    expect(data.disclaimer).toBe(CLINICAL_DISCLAIMER);
    expect(data.rules).toEqual([...ALL_RULE_IDS]);
    expect(data.supportedLoincCodes).toHaveLength(7);
    expect(data.samplePayload.patient.id).toBeTruthy();
  });

  it('13. POST /api/analyze geçerli vakada HTTP 200 + { ok: true, meta, result } döner', async () => {
    const demo = getDemoCaseById('case-1-renal-drug')!;
    const req = new Request('http://localhost:3000/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(demo.input),
    });

    const response = await postAnalyze(req);
    expect(response.status).toBe(200);

    const payload = await response.json();
    expect(payload.ok).toBe(true);
    expect(payload.meta.engineVersion).toBe('1.0.0');
    expect(typeof payload.meta.processedAt).toBe('string');
    expect(typeof payload.meta.durationMs).toBe('number');
    expect(payload.result.alerts.map((a: { ruleId: string }) => a.ruleId)).toEqual([
      'R01_METFORMIN_EGFR_CONTRA',
      'R03_NSAID_RENAL_RISK',
      'R05_EGFR_RAPID_DECLINE',
    ]);
    expect(payload.result.auditLog).toHaveLength(7);
  });

  it('14. POST /api/analyze geçersiz şemada stack trace sızdırmadan HTTP 400 + alan hataları döner', async () => {
    const invalidBody = {
      patient: { id: '', name: '' },
      observations: 'not-an-array',
      medications: [],
    };
    const req = new Request('http://localhost:3000/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invalidBody),
    });

    const response = await postAnalyze(req);
    expect(response.status).toBe(400);

    const text = await response.text();
    expect(text).not.toContain('at POST');
    expect(text).not.toContain('Error:');

    const payload = JSON.parse(text);
    expect(payload.ok).toBe(false);
    expect(payload.error).toBe('VALIDATION_ERROR');
    expect(Array.isArray(payload.fieldErrors)).toBe(true);
    expect(payload.fieldErrors.length).toBeGreaterThan(0);
    expect(payload.fieldErrors.some((e: { path: string }) => e.path.includes('patient.id'))).toBe(true);
  });

  it('15. POST /api/analyze bozuk JSON gövdesinde stack trace sızdırmadan HTTP 400 döner', async () => {
    const req = new Request('http://localhost:3000/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ invalid json',
    });

    const response = await postAnalyze(req);
    expect(response.status).toBe(400);

    const payload = await response.json();
    expect(payload.ok).toBe(false);
    expect(payload.error).toBe('INVALID_JSON');
  });

  it('16. GET /api/benchmark canlı doğrulama çıktısını HTTP 200 JSON olarak döner', async () => {
    const response = await getBenchmark();
    expect(response.status).toBe(200);

    const payload = await response.json();
    expect(payload.scenarios.length).toBeGreaterThanOrEqual(20);
    expect(payload.summary.failed).toBe(0);
    expect(payload.summary.falsePositives).toBe(0);
    expect(payload.summary.passRate).toBe(100);
  });
});
