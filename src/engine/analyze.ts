import { buildAuditLog } from './audit/audit';
import { buildFhirBundle } from './fhir/builder';
import { normalizePatientInput } from './fhir/normalize';
import { CLINICAL_DISCLAIMER, evaluateClinicalRules } from './rules/rules';
import type { AnalysisResult, ClinicalAlert, PatientInput } from './types';

export function analyzePatient(input: PatientInput): AnalysisResult {
  const normalized = normalizePatientInput(input);

  // Quarantined observations are NEVER passed to the FHIR builder or clinical rules engine.
  const fhirBundle = buildFhirBundle(
    normalized.patient,
    normalized.validObservations,
    normalized.medications,
  );

  const evaluations = evaluateClinicalRules(normalized.validObservations, normalized.medications);

  const alerts: ClinicalAlert[] = evaluations
    .map((e) => e.alert)
    .filter((alert): alert is ClinicalAlert => alert !== null);

  const auditLog = buildAuditLog(evaluations);

  return {
    patient: normalized.patient,
    normalizedObservations: normalized.normalizedObservations,
    validObservations: normalized.validObservations,
    quarantinedObservations: normalized.quarantinedObservations,
    medications: normalized.medications,
    dataQuality: normalized.dataQuality,
    fhirBundle,
    alerts,
    auditLog,
    disclaimer: CLINICAL_DISCLAIMER,
  };
}
