import type {
  FhirBundle,
  FhirBundleEntry,
  FhirMedicationRequest,
  FhirObservation,
  FhirPatient,
  NormalizedMedication,
  NormalizedObservation,
  NormalizedPatient,
} from '../types';

function mapMedicationStatusToFhir(
  status: NormalizedMedication['status'],
): FhirMedicationRequest['status'] {
  if (status === 'active') return 'active';
  if (status === 'stopped') return 'stopped';
  if (status === 'completed') return 'completed';
  return 'unknown';
}

export function buildFhirBundle(
  patient: NormalizedPatient,
  observations: NormalizedObservation[],
  medications: NormalizedMedication[],
): FhirBundle {
  const entries: FhirBundleEntry[] = [];

  const patientResource: FhirPatient = {
    resourceType: 'Patient',
    id: patient.id,
    name: [{ text: patient.name }],
    gender: patient.gender,
    ...(patient.birthDate ? { birthDate: patient.birthDate } : {}),
  };

  entries.push({
    fullUrl: `Patient/${patient.id}`,
    resource: patientResource,
  });

  // Defense-in-depth: strictly exclude any QUARANTINED observation from the FHIR Bundle.
  for (const obs of observations) {
    if (
      obs.status !== 'VALID' ||
      obs.loincCode === null ||
      obs.value === null ||
      obs.unit === null ||
      obs.ucumCode === null ||
      obs.effectiveDateTime === null
    ) {
      continue;
    }

    const obsResource: FhirObservation = {
      resourceType: 'Observation',
      id: obs.id,
      status: 'final',
      category: [
        {
          coding: [
            {
              system: 'http://terminology.hl7.org/CodeSystem/observation-category',
              code: 'laboratory',
              display: 'Laboratory',
            },
          ],
        },
      ],
      code: {
        coding: [
          {
            system: 'http://loinc.org',
            code: obs.loincCode,
            display: obs.displayName,
          },
        ],
        text: obs.displayName,
      },
      subject: {
        reference: `Patient/${patient.id}`,
      },
      effectiveDateTime: obs.effectiveDateTime,
      valueQuantity: {
        value: obs.value,
        unit: obs.unit,
        system: 'http://unitsofmeasure.org',
        code: obs.ucumCode,
      },
    };

    entries.push({
      fullUrl: `Observation/${obs.id}`,
      resource: obsResource,
    });
  }

  for (const med of medications) {
    const dosageText = [med.dose, med.frequency].filter(Boolean).join(' ').trim();
    const medResource: FhirMedicationRequest = {
      resourceType: 'MedicationRequest',
      id: med.id,
      status: mapMedicationStatusToFhir(med.status),
      intent: 'order',
      medicationCodeableConcept: {
        text: med.name,
        ...(med.rxNormCode
          ? {
              coding: [
                {
                  system: 'http://www.nlm.nih.gov/research/umls/rxnorm',
                  code: med.rxNormCode,
                  display: med.name,
                },
              ],
            }
          : {}),
      },
      subject: {
        reference: `Patient/${patient.id}`,
      },
      ...(med.startDate ? { authoredOn: med.startDate } : {}),
      ...(dosageText ? { dosageInstruction: [{ text: dosageText }] } : {}),
    };

    entries.push({
      fullUrl: `MedicationRequest/${med.id}`,
      resource: medResource,
    });
  }

  return {
    resourceType: 'Bundle',
    id: `bundle-${patient.id}`,
    type: 'collection',
    entry: entries,
  };
}
