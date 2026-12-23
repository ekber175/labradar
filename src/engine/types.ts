export type LabParameterKey =
  | 'egfr'
  | 'creatinine'
  | 'glucose'
  | 'hba1c'
  | 'hemoglobin'
  | 'potassium'
  | 'alt';

export type LoincCode =
  | '62238-1'
  | '2160-0'
  | '2345-7'
  | '4548-4'
  | '718-7'
  | '2823-3'
  | '1742-6';

export type StandardUnit =
  | 'mL/min/1.73m2'
  | 'mg/dL'
  | '%'
  | 'g/dL'
  | 'mmol/L'
  | 'U/L';

export type ObservationStatus = 'VALID' | 'QUARANTINED';

export type AlertSeverity = 'CRITICAL' | 'WARNING' | 'SUPPRESSED';

export type RuleId =
  | 'R01_METFORMIN_EGFR_CONTRA'
  | 'R02_METFORMIN_EGFR_REVIEW'
  | 'R03_NSAID_RENAL_RISK'
  | 'R04_HGB_SILENT_DROP'
  | 'R05_EGFR_RAPID_DECLINE'
  | 'R06_POTASSIUM_CRITICAL'
  | 'R07_NOISE_SUPPRESSION';

export type AuditStatus =
  | 'TRIGGERED'
  | 'NOT_TRIGGERED'
  | 'SUPPRESSED'
  | 'SKIPPED_INSUFFICIENT_DATA';

export interface RawLabObservation {
  id: string;
  parameter: string;
  value: number | string;
  unit: string;
  date: string;
  source?: string;
}

export interface RawMedication {
  id: string;
  name: string;
  status: string;
  dose?: string;
  frequency?: string;
  startDate?: string;
  rxNormCode?: string;
  atcCode?: string;
}

export interface PatientDemographics {
  id: string;
  name: string;
  birthDate?: string;
  gender?: 'male' | 'female' | 'other' | 'unknown';
}

export interface PatientInput {
  patient: PatientDemographics;
  observations: RawLabObservation[];
  medications: RawMedication[];
}

export interface NormalizedPatient {
  id: string;
  name: string;
  birthDate?: string;
  gender: 'male' | 'female' | 'other' | 'unknown';
}

export type MedicationStatus = 'active' | 'stopped' | 'completed' | 'inactive' | 'unknown';

export interface NormalizedMedication {
  id: string;
  name: string;
  normalizedName: string;
  status: MedicationStatus;
  isActive: boolean;
  dose?: string;
  frequency?: string;
  startDate?: string;
  rxNormCode?: string;
  atcCode?: string;
}

export interface NormalizedObservation {
  id: string;
  parameterKey: LabParameterKey | null;
  loincCode: LoincCode | null;
  displayName: string;
  status: ObservationStatus;
  value: number | null;
  unit: StandardUnit | null;
  ucumCode: string | null;
  rawParameter: string;
  rawValue: number | string;
  rawUnit: string;
  rawDate: string;
  effectiveDateTime: string | null;
  dateMs: number | null;
  unitConverted: boolean;
  conversionFormula?: string;
  quarantineReason?: string;
  quarantineCode?: DataQualityIssueCode;
  source?: string;
}

export type DataQualityIssueCode =
  | 'UNKNOWN_PARAMETER'
  | 'INVALID_NUMERIC_VALUE'
  | 'UNSUPPORTED_UNIT'
  | 'INVALID_DATE'
  | 'OUT_OF_PHYSIOLOGICAL_RANGE';

export interface DataQualityIssue {
  observationId: string;
  parameter: string;
  code: DataQualityIssueCode;
  status: 'QUARANTINED';
  reason: string;
  rawValue: number | string;
  rawUnit: string;
  rawDate: string;
  normalizedValue?: number;
  normalizedUnit?: StandardUnit;
  expectedRange?: { min: number; max: number; unit: StandardUnit };
}

export interface UnitConversionRecord {
  observationId: string;
  parameterKey: LabParameterKey;
  loincCode: LoincCode;
  rawValue: number;
  rawUnit: string;
  normalizedValue: number;
  normalizedUnit: StandardUnit;
  formula: string;
}

export interface DataQualityReport {
  totalObservations: number;
  validCount: number;
  quarantinedCount: number;
  convertedCount: number;
  issues: DataQualityIssue[];
  conversions: UnitConversionRecord[];
}

export interface FhirCoding {
  system: string;
  code: string;
  display?: string;
}

export interface FhirCodeableConcept {
  coding?: FhirCoding[];
  text?: string;
}

export interface FhirReference {
  reference: string;
}

export interface FhirQuantity {
  value: number;
  unit: string;
  system: 'http://unitsofmeasure.org';
  code: string;
}

export interface FhirPatient {
  resourceType: 'Patient';
  id: string;
  name: Array<{ text: string }>;
  gender: 'male' | 'female' | 'other' | 'unknown';
  birthDate?: string;
}

export interface FhirObservation {
  resourceType: 'Observation';
  id: string;
  status: 'final';
  category: FhirCodeableConcept[];
  code: FhirCodeableConcept;
  subject: FhirReference;
  effectiveDateTime: string;
  valueQuantity: FhirQuantity;
}

export interface FhirMedicationRequest {
  resourceType: 'MedicationRequest';
  id: string;
  status: 'active' | 'stopped' | 'completed' | 'unknown';
  intent: 'order';
  medicationCodeableConcept: FhirCodeableConcept;
  subject: FhirReference;
  authoredOn?: string;
  dosageInstruction?: Array<{ text: string }>;
}

export type FhirResource = FhirPatient | FhirObservation | FhirMedicationRequest;

export interface FhirBundleEntry {
  fullUrl: string;
  resource: FhirResource;
}

export interface FhirBundle {
  resourceType: 'Bundle';
  id: string;
  type: 'collection';
  entry: FhirBundleEntry[];
}

export interface ComputedMetric {
  label: string;
  value: number | string | null;
  unit?: string;
  details?: Record<string, number | string | boolean | null>;
}

export interface ClinicalAlert {
  ruleId: RuleId;
  severity: AlertSeverity;
  title: string;
  summary: string;
  guidelineRef: string;
  evidenceObservationIds: string[];
  computedMetric: ComputedMetric;
  disclaimer: string;
}

export interface AuditEntry {
  ruleId: RuleId;
  status: AuditStatus;
  severity: AlertSeverity;
  guidelineRef: string;
  threshold: string;
  evidenceObservationIds: string[];
  computedMetric: ComputedMetric | null;
  reason: string;
}

export interface AnalysisResult {
  patient: NormalizedPatient;
  normalizedObservations: NormalizedObservation[];
  validObservations: NormalizedObservation[];
  quarantinedObservations: NormalizedObservation[];
  medications: NormalizedMedication[];
  dataQuality: DataQualityReport;
  fhirBundle: FhirBundle;
  alerts: ClinicalAlert[];
  auditLog: AuditEntry[];
  disclaimer: string;
}
