import { describe, expect, it } from 'vitest';
import {
  ALL_RULE_IDS,
  CLINICAL_DISCLAIMER,
  analyzePatient,
  type AnalysisResult,
  type FhirObservation,
  type PatientInput,
  type RawLabObservation,
  type RawMedication,
} from '../index';

function makeInput(
  observations: RawLabObservation[] = [],
  medications: RawMedication[] = [],
): PatientInput {
  return {
    patient: {
      id: 'pat-001',
      name: 'Ayşe Yılmaz',
      birthDate: '1965-04-12',
      gender: 'female',
    },
    observations,
    medications,
  };
}

function getAudit(result: AnalysisResult, ruleId: (typeof ALL_RULE_IDS)[number]) {
  const entry = result.auditLog.find((a) => a.ruleId === ruleId);
  expect(entry).toBeDefined();
  return entry!;
}

describe('LabRadar Engine — Zod Doğrulama ve Determinizm', () => {
  it('1. Geçersiz PatientInput yapısında Zod doğrulama hatası fırlatır', () => {
    const invalidInput = {
      patient: { id: '', name: '' },
      observations: [],
      medications: [],
    } as PatientInput;

    expect(() => analyzePatient(invalidInput)).toThrow();
  });

  it('2. Aynı girdi ile tekrar çağrıldığında %100 deterministik ve özdeş çıktı üretir', () => {
    const input = makeInput(
      [
        { id: 'obs-1', parameter: 'eGFR', value: 80, unit: 'mL/min/1.73m2', date: '2024-07-01' },
        { id: 'obs-2', parameter: 'eGFR', value: 42, unit: 'mL/min/1.73m2', date: '2025-06-01' },
      ],
      [{ id: 'med-1', name: 'Metformin 1000mg', status: 'active' }],
    );

    const run1 = analyzePatient(input);
    const run2 = analyzePatient(input);

    expect(run1).toEqual(run2);
  });

  it('3. Virgüllü metin değerlerini sayıya çevirir, sayısal olmayan değerleri karantinaya alır', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'obs-valid', parameter: 'Potasyum', value: '4,6', unit: 'mmol/L', date: '2025-06-01' },
        { id: 'obs-bad', parameter: 'Potasyum', value: 'ölçülemedi', unit: 'mmol/L', date: '2025-06-02' },
      ]),
    );

    expect(result.validObservations).toHaveLength(1);
    expect(result.validObservations[0].value).toBe(4.6);
    expect(result.quarantinedObservations).toHaveLength(1);
    expect(result.quarantinedObservations[0].quarantineCode).toBe('INVALID_NUMERIC_VALUE');
  });
});

describe('LabRadar Engine — Birim Dönüşümleri (Büyük/Küçük Harf Duyarsız)', () => {
  it('4. Kreatinin umol/L -> mg/dL (/ 88.4) dönüşümünü büyük/küçük harf duyarsız yapar', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'cr-1', parameter: 'Kreatinin', value: 176.8, unit: 'UMOL/L', date: '2025-06-01' },
        { id: 'cr-2', parameter: 'Creatinine', value: 88.4, unit: 'µmol/L', date: '2025-06-02' },
      ]),
    );

    expect(result.validObservations).toHaveLength(2);
    expect(result.validObservations[0].value).toBeCloseTo(2.0, 3);
    expect(result.validObservations[0].unit).toBe('mg/dL');
    expect(result.validObservations[0].loincCode).toBe('2160-0');
    expect(result.validObservations[1].value).toBeCloseTo(1.0, 3);
    expect(result.dataQuality.convertedCount).toBe(2);
  });

  it('5. Glukoz mmol/L -> mg/dL (* 18.02) dönüşümünü doğru hesaplar', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'glu-1', parameter: 'Glukoz', value: 5.5, unit: 'MMOL/L', date: '2025-06-01' },
      ]),
    );

    expect(result.validObservations[0].value).toBeCloseTo(99.11, 2);
    expect(result.validObservations[0].unit).toBe('mg/dL');
    expect(result.validObservations[0].loincCode).toBe('2345-7');
    expect(result.validObservations[0].unitConverted).toBe(true);
  });

  it('6. HbA1c mmol/mol -> % ((değer * 0.0915) + 2.15) dönüşümünü doğru hesaplar', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'a1c-1', parameter: 'HbA1c', value: 48, unit: 'MMOL/MOL', date: '2025-06-01' },
      ]),
    );

    // (48 * 0.0915) + 2.15 = 6.542
    expect(result.validObservations[0].value).toBeCloseTo(6.542, 3);
    expect(result.validObservations[0].unit).toBe('%');
    expect(result.validObservations[0].loincCode).toBe('4548-4');
  });

  it('7. Hemoglobin g/L -> g/dL (/ 10) dönüşümünü doğru hesaplar', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'hgb-1', parameter: 'Hgb', value: 135, unit: 'G/L', date: '2025-06-01' },
      ]),
    );

    expect(result.validObservations[0].value).toBe(13.5);
    expect(result.validObservations[0].unit).toBe('g/dL');
    expect(result.validObservations[0].loincCode).toBe('718-7');
  });

  it('8. Potasyum mEq/L -> mmol/L (* 1) dönüşümünü büyük/küçük harf duyarsız yapar', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'k-1', parameter: 'Potasyum (K+)', value: 4.3, unit: 'MEQ/L', date: '2025-06-01' },
      ]),
    );

    expect(result.validObservations[0].value).toBe(4.3);
    expect(result.validObservations[0].unit).toBe('mmol/L');
    expect(result.validObservations[0].loincCode).toBe('2823-3');
    expect(result.validObservations[0].unitConverted).toBe(true);
  });

  it('9. eGFR ve ALT için büyük/küçük harf duyarsız birim ve LOINC eşleştirmesi yapar', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'egfr-1', parameter: '62238-1', value: 78, unit: 'ML/MIN/1.73M2', date: '2025-06-01' },
        { id: 'alt-1', parameter: 'alt', value: 28, unit: 'u/l', date: '2025-06-01' },
      ]),
    );

    expect(result.validObservations).toHaveLength(2);
    expect(result.validObservations[0].loincCode).toBe('62238-1');
    expect(result.validObservations[0].unit).toBe('mL/min/1.73m2');
    expect(result.validObservations[1].loincCode).toBe('1742-6');
    expect(result.validObservations[1].unit).toBe('U/L');
  });
});

describe('LabRadar Engine — Karantina Sınırları ve Veri Kalite Raporu', () => {
  it('10. Potasyum=45 (ondalık hatası) karantinaya alınır, silinmez, FHIR ve R06 motoruna ASLA girmez', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'k-typo', parameter: 'Potasyum', value: 45, unit: 'mmol/L', date: '2025-06-01' },
      ]),
    );

    expect(result.normalizedObservations).toHaveLength(1);
    expect(result.normalizedObservations[0].status).toBe('QUARANTINED');
    expect(result.validObservations).toHaveLength(0);
    expect(result.quarantinedObservations).toHaveLength(1);
    expect(result.dataQuality.quarantinedCount).toBe(1);
    expect(result.dataQuality.issues[0].observationId).toBe('k-typo');
    expect(result.dataQuality.issues[0].code).toBe('OUT_OF_PHYSIOLOGICAL_RANGE');

    // FHIR Bundle must not contain quarantined observation
    const fhirObs = result.fhirBundle.entry.filter((e) => e.resource.resourceType === 'Observation');
    expect(fhirObs).toHaveLength(0);

    // R06 must NOT be triggered by quarantined K=45
    const r06Audit = getAudit(result, 'R06_POTASSIUM_CRITICAL');
    expect(r06Audit.status).toBe('SKIPPED_INSUFFICIENT_DATA');
    expect(result.alerts.some((a) => a.ruleId === 'R06_POTASSIUM_CRITICAL')).toBe(false);
  });

  it('11. eGFR karantina sınırları (< 1 veya > 200 karantina; 1 ve 200 geçerli)', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'e-low', parameter: 'eGFR', value: 0.9, unit: 'mL/min/1.73m2', date: '2025-06-01' },
        { id: 'e-min', parameter: 'eGFR', value: 1, unit: 'mL/min/1.73m2', date: '2025-06-02' },
        { id: 'e-max', parameter: 'eGFR', value: 200, unit: 'mL/min/1.73m2', date: '2025-06-03' },
        { id: 'e-high', parameter: 'eGFR', value: 200.1, unit: 'mL/min/1.73m2', date: '2025-06-04' },
      ]),
    );

    expect(result.validObservations.map((o) => o.id)).toEqual(['e-min', 'e-max']);
    expect(result.quarantinedObservations.map((o) => o.id)).toEqual(['e-low', 'e-high']);
  });

  it('12. Kreatinin karantina sınırları (< 0.1 veya > 30.0 karantina; 0.1 ve 30.0 geçerli)', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'c-low', parameter: 'Kreatinin', value: 0.09, unit: 'mg/dL', date: '2025-06-01' },
        { id: 'c-min', parameter: 'Kreatinin', value: 0.1, unit: 'mg/dL', date: '2025-06-02' },
        { id: 'c-max', parameter: 'Kreatinin', value: 30.0, unit: 'mg/dL', date: '2025-06-03' },
        { id: 'c-high', parameter: 'Kreatinin', value: 30.1, unit: 'mg/dL', date: '2025-06-04' },
      ]),
    );

    expect(result.validObservations.map((o) => o.id)).toEqual(['c-min', 'c-max']);
    expect(result.quarantinedObservations.map((o) => o.id)).toEqual(['c-low', 'c-high']);
  });

  it('13. Glukoz karantina sınırları (< 15 veya > 1500 karantina; 15 ve 1500 geçerli)', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'g-low', parameter: 'Glukoz', value: 14.9, unit: 'mg/dL', date: '2025-06-01' },
        { id: 'g-min', parameter: 'Glukoz', value: 15, unit: 'mg/dL', date: '2025-06-02' },
        { id: 'g-max', parameter: 'Glukoz', value: 1500, unit: 'mg/dL', date: '2025-06-03' },
        { id: 'g-high', parameter: 'Glukoz', value: 1500.5, unit: 'mg/dL', date: '2025-06-04' },
      ]),
    );

    expect(result.validObservations.map((o) => o.id)).toEqual(['g-min', 'g-max']);
    expect(result.quarantinedObservations.map((o) => o.id)).toEqual(['g-low', 'g-high']);
  });

  it('14. HbA1c ve Hemoglobin karantina sınırları doğru uygulanır', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'a-low', parameter: 'HbA1c', value: 2.9, unit: '%', date: '2025-06-01' },
        { id: 'a-min', parameter: 'HbA1c', value: 3.0, unit: '%', date: '2025-06-02' },
        { id: 'a-max', parameter: 'HbA1c', value: 25.0, unit: '%', date: '2025-06-03' },
        { id: 'a-high', parameter: 'HbA1c', value: 25.1, unit: '%', date: '2025-06-04' },
        { id: 'h-low', parameter: 'Hemoglobin', value: 1.9, unit: 'g/dL', date: '2025-06-01' },
        { id: 'h-min', parameter: 'Hemoglobin', value: 2.0, unit: 'g/dL', date: '2025-06-02' },
        { id: 'h-max', parameter: 'Hemoglobin', value: 25.0, unit: 'g/dL', date: '2025-06-03' },
        { id: 'h-high', parameter: 'Hemoglobin', value: 25.1, unit: 'g/dL', date: '2025-06-04' },
      ]),
    );

    expect(result.validObservations.map((o) => o.id)).toEqual(['a-min', 'a-max', 'h-min', 'h-max']);
    expect(result.quarantinedObservations.map((o) => o.id)).toEqual([
      'a-low',
      'a-high',
      'h-low',
      'h-high',
    ]);
  });

  it('15. Potasyum (< 1.5 veya > 10.0) ve ALT (< 0 veya > 10000) karantina sınırları doğru uygulanır', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'k-low', parameter: 'Potasyum', value: 1.4, unit: 'mmol/L', date: '2025-06-01' },
        { id: 'k-min', parameter: 'Potasyum', value: 1.5, unit: 'mmol/L', date: '2025-06-02' },
        { id: 'k-max', parameter: 'Potasyum', value: 10.0, unit: 'mmol/L', date: '2025-06-03' },
        { id: 'k-high', parameter: 'Potasyum', value: 10.1, unit: 'mmol/L', date: '2025-06-04' },
        { id: 'alt-low', parameter: 'ALT', value: -1, unit: 'U/L', date: '2025-06-01' },
        { id: 'alt-min', parameter: 'ALT', value: 0, unit: 'U/L', date: '2025-06-02' },
        { id: 'alt-max', parameter: 'ALT', value: 10000, unit: 'U/L', date: '2025-06-03' },
        { id: 'alt-high', parameter: 'ALT', value: 10001, unit: 'U/L', date: '2025-06-04' },
      ]),
    );

    expect(result.validObservations.map((o) => o.id)).toEqual([
      'k-min',
      'k-max',
      'alt-min',
      'alt-max',
    ]);
    expect(result.quarantinedObservations.map((o) => o.id)).toEqual([
      'k-low',
      'k-high',
      'alt-low',
      'alt-high',
    ]);
  });

  it('16. Geçersiz tarih, bilinmeyen parametre ve desteklenmeyen birim karantinaya alınır', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'bad-date', parameter: 'ALT', value: 25, unit: 'U/L', date: '2025-02-30' },
        { id: 'bad-param', parameter: 'BilinmeyenTest', value: 12, unit: 'U/L', date: '2025-06-01' },
        { id: 'bad-unit', parameter: 'Kreatinin', value: 1.1, unit: 'kg/L', date: '2025-06-01' },
      ]),
    );

    expect(result.validObservations).toHaveLength(0);
    expect(result.quarantinedObservations).toHaveLength(3);
    expect(result.dataQuality.issues.map((i) => i.code)).toEqual([
      'INVALID_DATE',
      'UNKNOWN_PARAMETER',
      'UNSUPPORTED_UNIT',
    ]);
  });
});

describe('LabRadar Engine — HL7 FHIR R4 Bundle ve LOINC Yapısı', () => {
  it('17. Yalnızca geçerli ölçümlerden HL7 FHIR R4 collection Bundle üretir ve LOINC kodlarını atar', () => {
    const result = analyzePatient(
      makeInput(
        [
          { id: 'o-egfr', parameter: 'eGFR', value: 65, unit: 'mL/min/1.73m2', date: '2025-06-01' },
          { id: 'o-cr', parameter: 'Kreatinin', value: 88.4, unit: 'umol/L', date: '2025-06-01' },
          { id: 'o-glu', parameter: 'Glukoz', value: 95, unit: 'mg/dL', date: '2025-06-01' },
          { id: 'o-a1c', parameter: 'HbA1c', value: 5.7, unit: '%', date: '2025-06-01' },
          { id: 'o-hgb', parameter: 'Hemoglobin', value: 138, unit: 'g/L', date: '2025-06-01' },
          { id: 'o-k', parameter: 'Potasyum', value: 4.1, unit: 'mEq/L', date: '2025-06-01' },
          { id: 'o-alt', parameter: 'ALT', value: 22, unit: 'U/L', date: '2025-06-01' },
          { id: 'o-bad', parameter: 'Potasyum', value: 45, unit: 'mmol/L', date: '2025-06-01' },
        ],
        [{ id: 'med-1', name: 'Amlodipin 5mg', status: 'active', dose: '5mg', frequency: '1x1' }],
      ),
    );

    const { fhirBundle } = result;
    expect(fhirBundle.resourceType).toBe('Bundle');
    expect(fhirBundle.type).toBe('collection');

    const patients = fhirBundle.entry.filter((e) => e.resource.resourceType === 'Patient');
    const observations = fhirBundle.entry
      .filter((e) => e.resource.resourceType === 'Observation')
      .map((e) => e.resource as FhirObservation);
    const meds = fhirBundle.entry.filter((e) => e.resource.resourceType === 'MedicationRequest');

    expect(patients).toHaveLength(1);
    expect(meds).toHaveLength(1);
    expect(observations).toHaveLength(7);
    expect(observations.some((o) => o.id === 'o-bad')).toBe(false);

    const loincCodes = observations.map((o) => o.code.coding?.[0].code);
    expect(loincCodes).toEqual([
      '62238-1',
      '2160-0',
      '2345-7',
      '4548-4',
      '718-7',
      '2823-3',
      '1742-6',
    ]);

    for (const obs of observations) {
      expect(obs.code.coding?.[0].system).toBe('http://loinc.org');
      expect(obs.subject.reference).toBe('Patient/pat-001');
      expect(obs.status).toBe('final');
    }
  });
});

describe('LabRadar Engine — R01 & R02 (Metformin + eGFR Sınır Değerleri)', () => {
  it('18. Aktif Metformin + eGFR=29 -> R01 CRITICAL tetiklenir, R02 tetiklenmez', () => {
    const result = analyzePatient(
      makeInput(
        [{ id: 'e-29', parameter: 'eGFR', value: 29, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
        [{ id: 'm-1', name: 'Metformin 1000 mg', status: 'active' }],
      ),
    );

    const r01Alert = result.alerts.find((a) => a.ruleId === 'R01_METFORMIN_EGFR_CONTRA');
    expect(r01Alert).toBeDefined();
    expect(r01Alert?.severity).toBe('CRITICAL');
    expect(r01Alert?.guidelineRef).toBe('KDIGO 2024');
    expect(r01Alert?.evidenceObservationIds).toEqual(['e-29']);
    expect(getAudit(result, 'R01_METFORMIN_EGFR_CONTRA').status).toBe('TRIGGERED');
    expect(getAudit(result, 'R02_METFORMIN_EGFR_REVIEW').status).toBe('NOT_TRIGGERED');
  });

  it('19. Aktif Metformin + eGFR=30 -> R01 tetiklenmez, R02 WARNING tetiklenir', () => {
    const result = analyzePatient(
      makeInput(
        [{ id: 'e-30', parameter: 'eGFR', value: 30, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
        [{ id: 'm-1', name: 'Metformin', status: 'active' }],
      ),
    );

    expect(getAudit(result, 'R01_METFORMIN_EGFR_CONTRA').status).toBe('NOT_TRIGGERED');
    expect(getAudit(result, 'R02_METFORMIN_EGFR_REVIEW').status).toBe('TRIGGERED');
    const r02Alert = result.alerts.find((a) => a.ruleId === 'R02_METFORMIN_EGFR_REVIEW');
    expect(r02Alert?.severity).toBe('WARNING');
    expect(r02Alert?.guidelineRef).toBe('KDIGO 2024');
  });

  it('20. Aktif Metformin + eGFR=44 -> R02 WARNING tetiklenir', () => {
    const result = analyzePatient(
      makeInput(
        [{ id: 'e-44', parameter: 'eGFR', value: 44, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
        [{ id: 'm-1', name: 'Glucophage (Metformin)', status: 'active' }],
      ),
    );

    expect(getAudit(result, 'R01_METFORMIN_EGFR_CONTRA').status).toBe('NOT_TRIGGERED');
    expect(getAudit(result, 'R02_METFORMIN_EGFR_REVIEW').status).toBe('TRIGGERED');
  });

  it('21. Aktif Metformin + eGFR=45 -> ne R01 ne R02 tetiklenir', () => {
    const result = analyzePatient(
      makeInput(
        [{ id: 'e-45', parameter: 'eGFR', value: 45, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
        [{ id: 'm-1', name: 'Metformin', status: 'active' }],
      ),
    );

    expect(getAudit(result, 'R01_METFORMIN_EGFR_CONTRA').status).toBe('NOT_TRIGGERED');
    expect(getAudit(result, 'R02_METFORMIN_EGFR_REVIEW').status).toBe('NOT_TRIGGERED');
  });

  it('22. Durdurulmuş (stopped) Metformin + eGFR=22 -> R01 ve R02 tetiklenmez', () => {
    const result = analyzePatient(
      makeInput(
        [{ id: 'e-22', parameter: 'eGFR', value: 22, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
        [{ id: 'm-1', name: 'Metformin', status: 'stopped' }],
      ),
    );

    expect(getAudit(result, 'R01_METFORMIN_EGFR_CONTRA').status).toBe('NOT_TRIGGERED');
    expect(getAudit(result, 'R02_METFORMIN_EGFR_REVIEW').status).toBe('NOT_TRIGGERED');
  });

  it('23. Aktif Metformin var ama geçerli eGFR yok -> R01 ve R02 SKIPPED_INSUFFICIENT_DATA', () => {
    const result = analyzePatient(
      makeInput(
        [{ id: 'e-bad', parameter: 'eGFR', value: 250, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
        [{ id: 'm-1', name: 'Metformin', status: 'active' }],
      ),
    );

    expect(getAudit(result, 'R01_METFORMIN_EGFR_CONTRA').status).toBe('SKIPPED_INSUFFICIENT_DATA');
    expect(getAudit(result, 'R02_METFORMIN_EGFR_REVIEW').status).toBe('SKIPPED_INSUFFICIENT_DATA');
  });
});

describe('LabRadar Engine — R03 (NSAID + Renal Risk Sınır Değerleri)', () => {
  it('24. Aktif NSAID (İbuprofen) + eGFR=44 -> R03 CRITICAL tetiklenir', () => {
    const result = analyzePatient(
      makeInput(
        [{ id: 'e-44', parameter: 'eGFR', value: 44, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
        [{ id: 'm-nsaid', name: 'İbuprofen 600mg', status: 'active' }],
      ),
    );

    const alert = result.alerts.find((a) => a.ruleId === 'R03_NSAID_RENAL_RISK');
    expect(alert?.severity).toBe('CRITICAL');
    expect(alert?.guidelineRef).toBe('KDIGO 2024');
    expect(getAudit(result, 'R03_NSAID_RENAL_RISK').status).toBe('TRIGGERED');
  });

  it('25. Aktif NSAID (Diklofenak / Naproksen) + eGFR=45 -> R03 tetiklenmez', () => {
    const result = analyzePatient(
      makeInput(
        [{ id: 'e-45', parameter: 'eGFR', value: 45, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
        [{ id: 'm-nsaid', name: 'Diklofenak Sodyum 75mg', status: 'active' }],
      ),
    );

    expect(getAudit(result, 'R03_NSAID_RENAL_RISK').status).toBe('NOT_TRIGGERED');
  });

  it('26. Pasif/durdurulmuş Naproksen + eGFR=35 -> R03 tetiklenmez', () => {
    const result = analyzePatient(
      makeInput(
        [{ id: 'e-35', parameter: 'eGFR', value: 35, unit: 'mL/min/1.73m2', date: '2025-06-01' }],
        [{ id: 'm-nsaid', name: 'Naproksen 500mg', status: 'stopped' }],
      ),
    );

    expect(getAudit(result, 'R03_NSAID_RENAL_RISK').status).toBe('NOT_TRIGGERED');
  });
});

describe('LabRadar Engine — R04 (Sessiz Hemoglobin Düşüşü — 180 Gün)', () => {
  it('27. Son 180 günde tam 2.0 g/dL düşüş (son değer normal aralıkta olsa bile) -> R04 WARNING tetiklenir', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'h-1', parameter: 'Hemoglobin', value: 15.2, unit: 'g/dL', date: '2025-02-01' },
        { id: 'h-2', parameter: 'Hemoglobin', value: 13.2, unit: 'g/dL', date: '2025-06-01' },
      ]),
    );

    const alert = result.alerts.find((a) => a.ruleId === 'R04_HGB_SILENT_DROP');
    expect(alert?.severity).toBe('WARNING');
    expect(alert?.evidenceObservationIds).toEqual(['h-1', 'h-2']);
    expect(alert?.computedMetric.value).toBe(2);
    expect(getAudit(result, 'R04_HGB_SILENT_DROP').status).toBe('TRIGGERED');
  });

  it('28. IEEE 754 hassas sınır (12.1 -> 10.1 = tam 2.0 g/dL düşüş) -> R04 tetiklenir', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'h-1', parameter: 'Hemoglobin', value: 12.1, unit: 'g/dL', date: '2025-03-01' },
        { id: 'h-2', parameter: 'Hemoglobin', value: 10.1, unit: 'g/dL', date: '2025-06-01' },
      ]),
    );

    expect(getAudit(result, 'R04_HGB_SILENT_DROP').status).toBe('TRIGGERED');
  });

  it('29. Son 180 günde 1.9 g/dL düşüş -> R04 tetiklenmez', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'h-1', parameter: 'Hemoglobin', value: 14.0, unit: 'g/dL', date: '2025-02-01' },
        { id: 'h-2', parameter: 'Hemoglobin', value: 12.1, unit: 'g/dL', date: '2025-06-01' },
      ]),
    );

    expect(getAudit(result, 'R04_HGB_SILENT_DROP').status).toBe('NOT_TRIGGERED');
  });

  it('30. Tam 180 gün aralığındaki önceki ölçüm pencereye dahil edilir ve R04 tetiklenir', () => {
    // 2025-01-01 -> 2025-06-30 = exactly 180 days (2025 is not a leap year)
    const result = analyzePatient(
      makeInput([
        { id: 'h-180', parameter: 'Hemoglobin', value: 14.8, unit: 'g/dL', date: '2025-01-01' },
        { id: 'h-now', parameter: 'Hemoglobin', value: 12.6, unit: 'g/dL', date: '2025-06-30' },
      ]),
    );

    expect(getAudit(result, 'R04_HGB_SILENT_DROP').status).toBe('TRIGGERED');
  });

  it('31. 181 gün önceki ölçüm 180 günlük pencere dışında kalır -> R04 SKIPPED_INSUFFICIENT_DATA', () => {
    // 2024-12-31 -> 2025-06-30 = 181 days
    const result = analyzePatient(
      makeInput([
        { id: 'h-181', parameter: 'Hemoglobin', value: 14.8, unit: 'g/dL', date: '2024-12-31' },
        { id: 'h-now', parameter: 'Hemoglobin', value: 12.6, unit: 'g/dL', date: '2025-06-30' },
      ]),
    );

    expect(getAudit(result, 'R04_HGB_SILENT_DROP').status).toBe('SKIPPED_INSUFFICIENT_DATA');
    expect(result.alerts.some((a) => a.ruleId === 'R04_HGB_SILENT_DROP')).toBe(false);
  });

  it('32. Sırasız girdi ve g/L birim dönüşümünde penceredeki en yüksek (tepe) değeri esas alır', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'h-latest', parameter: 'Hemoglobin', value: 128, unit: 'g/L', date: '2025-06-15' },
        { id: 'h-old', parameter: 'Hemoglobin', value: 13.5, unit: 'g/dL', date: '2025-02-01' },
        { id: 'h-peak', parameter: 'Hemoglobin', value: 150, unit: 'g/L', date: '2025-04-01' },
      ]),
    );

    const alert = result.alerts.find((a) => a.ruleId === 'R04_HGB_SILENT_DROP');
    expect(alert).toBeDefined();
    expect(alert?.evidenceObservationIds).toEqual(['h-peak', 'h-latest']);
    expect(alert?.computedMetric.value).toBeCloseTo(2.2, 3);
  });
});

describe('LabRadar Engine — R05 (Hızlı eGFR Düşüşü — 365 Gün / >= %25)', () => {
  it('33. 365 gün içinde tam %25 düşüş (80 -> 60) -> R05 CRITICAL tetiklenir', () => {
    // 2024-06-01 -> 2025-06-01 = exactly 365 days
    const result = analyzePatient(
      makeInput([
        { id: 'e-old', parameter: 'eGFR', value: 80, unit: 'mL/min/1.73m2', date: '2024-06-01' },
        { id: 'e-new', parameter: 'eGFR', value: 60, unit: 'mL/min/1.73m2', date: '2025-06-01' },
      ]),
    );

    const alert = result.alerts.find((a) => a.ruleId === 'R05_EGFR_RAPID_DECLINE');
    expect(alert?.severity).toBe('CRITICAL');
    expect(alert?.guidelineRef).toBe('KDIGO 2024');
    expect(alert?.computedMetric.value).toBe(25);
    expect(alert?.evidenceObservationIds).toEqual(['e-old', 'e-new']);
    expect(getAudit(result, 'R05_EGFR_RAPID_DECLINE').status).toBe('TRIGGERED');
  });

  it('34. 365 gün içinde %24.9 düşüş (80 -> 60.1) -> R05 tetiklenmez', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'e-old', parameter: 'eGFR', value: 80, unit: 'mL/min/1.73m2', date: '2024-07-01' },
        { id: 'e-new', parameter: 'eGFR', value: 60.1, unit: 'mL/min/1.73m2', date: '2025-06-01' },
      ]),
    );

    expect(getAudit(result, 'R05_EGFR_RAPID_DECLINE').status).toBe('NOT_TRIGGERED');
  });

  it('35. 366 gün önceki ölçüm 365 günlük pencere dışında kalır -> R05 SKIPPED_INSUFFICIENT_DATA', () => {
    // 2024-05-31 -> 2025-06-01 = 366 days
    const result = analyzePatient(
      makeInput([
        { id: 'e-366', parameter: 'eGFR', value: 90, unit: 'mL/min/1.73m2', date: '2024-05-31' },
        { id: 'e-now', parameter: 'eGFR', value: 50, unit: 'mL/min/1.73m2', date: '2025-06-01' },
      ]),
    );

    expect(getAudit(result, 'R05_EGFR_RAPID_DECLINE').status).toBe('SKIPPED_INSUFFICIENT_DATA');
  });
});

describe('LabRadar Engine — R06 (Kritik Potasyum Sınır Değerleri)', () => {
  it('36. Potasyum >= 5.5 mmol/L (tam sınır 5.5) -> R06 CRITICAL tetiklenir', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'k-hi', parameter: 'Potasyum', value: 5.5, unit: 'mmol/L', date: '2025-06-01' },
      ]),
    );

    const alert = result.alerts.find((a) => a.ruleId === 'R06_POTASSIUM_CRITICAL');
    expect(alert?.severity).toBe('CRITICAL');
    expect(alert?.evidenceObservationIds).toEqual(['k-hi']);
    expect(getAudit(result, 'R06_POTASSIUM_CRITICAL').status).toBe('TRIGGERED');
  });

  it('37. Potasyum = 5.4 mmol/L -> R06 tetiklenmez', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'k-ok1', parameter: 'Potasyum', value: 5.4, unit: 'mmol/L', date: '2025-06-01' },
      ]),
    );

    expect(getAudit(result, 'R06_POTASSIUM_CRITICAL').status).toBe('NOT_TRIGGERED');
  });

  it('38. Potasyum <= 3.0 mmol/L (tam sınır 3.0 mEq/L) -> R06 CRITICAL tetiklenir', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'k-lo', parameter: 'K+', value: 3.0, unit: 'mEq/L', date: '2025-06-01' },
      ]),
    );

    expect(getAudit(result, 'R06_POTASSIUM_CRITICAL').status).toBe('TRIGGERED');
  });

  it('39. Potasyum = 3.1 mmol/L -> R06 tetiklenmez', () => {
    const result = analyzePatient(
      makeInput([
        { id: 'k-ok2', parameter: 'Potasyum', value: 3.1, unit: 'mmol/L', date: '2025-06-01' },
      ]),
    );

    expect(getAudit(result, 'R06_POTASSIUM_CRITICAL').status).toBe('NOT_TRIGGERED');
  });
});

describe('LabRadar Engine — R07 (Gürültü Bastırma / Alarm Yorgunluğu Önleme)', () => {
  it('40. Diyabet ilacı yokken tek seferlik 101–115 mg/dL glukoz -> CRITICAL/WARNING üretilmez, SUPPRESSED yazılır', () => {
    const rLow = analyzePatient(
      makeInput([
        { id: 'g-101', parameter: 'Glukoz', value: 101, unit: 'mg/dL', date: '2025-06-01' },
      ]),
    );
    const rHigh = analyzePatient(
      makeInput([
        { id: 'g-115', parameter: 'Glukoz', value: 115, unit: 'mg/dL', date: '2025-06-01' },
      ]),
    );

    for (const res of [rLow, rHigh]) {
      expect(res.alerts.filter((a) => a.severity === 'CRITICAL' || a.severity === 'WARNING')).toHaveLength(0);
      const suppressed = res.alerts.find((a) => a.ruleId === 'R07_NOISE_SUPPRESSION');
      expect(suppressed?.severity).toBe('SUPPRESSED');
      expect(getAudit(res, 'R07_NOISE_SUPPRESSION').status).toBe('SUPPRESSED');
    }
  });

  it('41. Diyabet ilacı (İnsülin / SGLT2i / Metformin) kullanan hastada glukoz 108 mg/dL bastırılmaz', () => {
    const res = analyzePatient(
      makeInput(
        [{ id: 'g-108', parameter: 'Glukoz', value: 108, unit: 'mg/dL', date: '2025-06-01' }],
        [{ id: 'm-dm', name: 'Empagliflozin 10mg (SGLT2i)', status: 'active' }],
      ),
    );

    expect(getAudit(res, 'R07_NOISE_SUPPRESSION').status).toBe('NOT_TRIGGERED');
  });

  it('42. Tekrarlayan 101–115 mg/dL glukoz ölçümleri tek seferlik olmadığı için bastırılmaz', () => {
    const res = analyzePatient(
      makeInput([
        { id: 'g-1', parameter: 'Glukoz', value: 106, unit: 'mg/dL', date: '2025-04-01' },
        { id: 'g-2', parameter: 'Glukoz', value: 111, unit: 'mg/dL', date: '2025-06-01' },
      ]),
    );

    expect(getAudit(res, 'R07_NOISE_SUPPRESSION').status).toBe('NOT_TRIGGERED');
  });

  it('43. İzole 41–55 U/L ALT yüksekliği -> CRITICAL/WARNING üretilmez, SUPPRESSED yazılır', () => {
    const rLow = analyzePatient(
      makeInput([{ id: 'alt-41', parameter: 'ALT', value: 41, unit: 'U/L', date: '2025-06-01' }]),
    );
    const rHigh = analyzePatient(
      makeInput([{ id: 'alt-55', parameter: 'ALT', value: 55, unit: 'U/L', date: '2025-06-01' }]),
    );

    for (const res of [rLow, rHigh]) {
      expect(res.alerts.filter((a) => a.severity === 'CRITICAL' || a.severity === 'WARNING')).toHaveLength(0);
      expect(getAudit(res, 'R07_NOISE_SUPPRESSION').status).toBe('SUPPRESSED');
    }
  });

  it('44. Glukoz 100/116 veya ALT 40/56 eşik dışıdır -> R07 NOT_TRIGGERED', () => {
    const res = analyzePatient(
      makeInput([
        { id: 'g-100', parameter: 'Glukoz', value: 100, unit: 'mg/dL', date: '2025-06-01' },
        { id: 'alt-56', parameter: 'ALT', value: 56, unit: 'U/L', date: '2025-06-01' },
      ]),
    );

    expect(getAudit(res, 'R07_NOISE_SUPPRESSION').status).toBe('NOT_TRIGGERED');
  });
});

describe('LabRadar Engine — Çoklu Kural Çakışması, Alert Sözleşmesi ve 7 Kurallı Audit Log', () => {
  it('45. Çoklu kural çakışmasında tüm kurallar bağımsız değerlendirilir, her Alert zorunlu alanları taşır ve Audit Log eksiksiz 7 kural içerir', () => {
    const result = analyzePatient(
      makeInput(
        [
          { id: 'egfr-1', parameter: 'eGFR', value: 56, unit: 'mL/min/1.73m2', date: '2024-09-01' },
          { id: 'egfr-2', parameter: 'eGFR', value: 26, unit: 'mL/min/1.73m2', date: '2025-06-01' },
          { id: 'hgb-1', parameter: 'Hemoglobin', value: 145, unit: 'g/L', date: '2025-02-01' },
          { id: 'hgb-2', parameter: 'Hemoglobin', value: 12.1, unit: 'g/dL', date: '2025-06-01' },
          { id: 'k-valid', parameter: 'Potasyum', value: 5.8, unit: 'mEq/L', date: '2025-06-01' },
          { id: 'k-typo', parameter: 'Potasyum', value: 45, unit: 'mmol/L', date: '2025-06-02' },
          { id: 'alt-1', parameter: 'ALT', value: 48, unit: 'U/L', date: '2025-06-01' },
        ],
        [
          { id: 'med-1', name: 'Metformin 1000mg', status: 'active' },
          { id: 'med-2', name: 'Diklofenak 50mg', status: 'active' },
        ],
      ),
    );

    // 1. Quarantined K=45 did not overwrite valid K=5.8 and did not enter FHIR
    expect(result.dataQuality.quarantinedCount).toBe(1);
    expect(result.quarantinedObservations[0].id).toBe('k-typo');
    expect(
      result.fhirBundle.entry.some(
        (e) => e.resource.resourceType === 'Observation' && e.resource.id === 'k-typo',
      ),
    ).toBe(false);

    // 2. Triggered rules: R01, R03, R04, R05, R06 (+ R07 SUPPRESSED for isolated ALT=48)
    const triggeredIds = result.alerts.map((a) => a.ruleId);
    expect(triggeredIds).toEqual([
      'R01_METFORMIN_EGFR_CONTRA',
      'R03_NSAID_RENAL_RISK',
      'R04_HGB_SILENT_DROP',
      'R05_EGFR_RAPID_DECLINE',
      'R06_POTASSIUM_CRITICAL',
      'R07_NOISE_SUPPRESSION',
    ]);

    // 3. Every single Alert must carry all mandatory fields & exact disclaimer
    for (const alert of result.alerts) {
      expect(alert.ruleId).toBeTruthy();
      expect(['CRITICAL', 'WARNING', 'SUPPRESSED']).toContain(alert.severity);
      expect(alert.title.length).toBeGreaterThan(0);
      expect(alert.summary.length).toBeGreaterThan(0);
      expect(alert.guidelineRef.length).toBeGreaterThan(0);
      expect(alert.evidenceObservationIds.length).toBeGreaterThan(0);
      expect(alert.computedMetric).toBeDefined();
      expect(alert.disclaimer).toBe(CLINICAL_DISCLAIMER);
      expect(alert.disclaimer).toBe('Tanı veya reçete niteliği taşımaz; klinik karar hekime aittir.');
    }

    // 4. Audit Log must ALWAYS contain all 7 rules in deterministic order
    expect(result.auditLog).toHaveLength(7);
    expect(result.auditLog.map((e) => e.ruleId)).toEqual([...ALL_RULE_IDS]);
    expect(getAudit(result, 'R01_METFORMIN_EGFR_CONTRA').status).toBe('TRIGGERED');
    expect(getAudit(result, 'R02_METFORMIN_EGFR_REVIEW').status).toBe('NOT_TRIGGERED');
    expect(getAudit(result, 'R03_NSAID_RENAL_RISK').status).toBe('TRIGGERED');
    expect(getAudit(result, 'R04_HGB_SILENT_DROP').status).toBe('TRIGGERED');
    expect(getAudit(result, 'R05_EGFR_RAPID_DECLINE').status).toBe('TRIGGERED');
    expect(getAudit(result, 'R06_POTASSIUM_CRITICAL').status).toBe('TRIGGERED');
    expect(getAudit(result, 'R07_NOISE_SUPPRESSION').status).toBe('SUPPRESSED');
  });

  it('46. Hiç ölçüm ve ilaç olmayan boş hastada dahi 7 kurallı eksiksiz Audit Log üretir', () => {
    const result = analyzePatient(makeInput([], []));

    expect(result.alerts).toHaveLength(0);
    expect(result.auditLog).toHaveLength(7);
    expect(result.auditLog.map((e) => e.ruleId)).toEqual([...ALL_RULE_IDS]);
    expect(getAudit(result, 'R04_HGB_SILENT_DROP').status).toBe('SKIPPED_INSUFFICIENT_DATA');
    expect(getAudit(result, 'R05_EGFR_RAPID_DECLINE').status).toBe('SKIPPED_INSUFFICIENT_DATA');
    expect(getAudit(result, 'R06_POTASSIUM_CRITICAL').status).toBe('SKIPPED_INSUFFICIENT_DATA');
    expect(getAudit(result, 'R07_NOISE_SUPPRESSION').status).toBe('SKIPPED_INSUFFICIENT_DATA');
  });
});
