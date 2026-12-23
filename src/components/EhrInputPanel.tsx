'use client';

import {
  parseLabCsv,
  type NormalizedObservation,
  type PatientInput,
  type RawLabObservation,
  type RawMedication,
} from '@/engine';
import {
  AlertTriangle,
  Eye,
  FileSpreadsheet,
  FlaskConical,
  Pencil,
  Pill,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import { useMemo, useState } from 'react';

interface EhrInputPanelProps {
  input: PatientInput;
  normalizedObservations?: NormalizedObservation[];
  isModified: boolean;
  onChange: (next: PatientInput) => void;
  onReset: () => void;
}

const PRESET_MEDICATIONS: Array<{ name: string; dose: string; frequency: string }> = [
  { name: 'Metformin 1000 mg', dose: '1000 mg', frequency: '2x1' },
  { name: 'İbuprofen 600 mg', dose: '600 mg', frequency: '2x1' },
  { name: 'Naproksen 500 mg', dose: '500 mg', frequency: '2x1' },
  { name: 'Diklofenak 75 mg', dose: '75 mg', frequency: '1x1' },
  { name: 'İnsülin Glargin 20 IU', dose: '20 IU', frequency: '1x1' },
  { name: 'Empagliflozin 10 mg', dose: '10 mg', frequency: '1x1' },
];

const PARAMETER_SUGGESTIONS = [
  'eGFR',
  'Kreatinin',
  'Glukoz',
  'HbA1c',
  'Hemoglobin',
  'Potasyum',
  'ALT',
];

const UNIT_SUGGESTIONS = [
  'mL/min/1.73m2',
  'mg/dL',
  'umol/L',
  'mmol/L',
  '%',
  'mmol/mol',
  'g/dL',
  'g/L',
  'mEq/L',
  'U/L',
];

const SAMPLE_DIRTY_CSV = `Parametre;Değer;Birim;Tarih
eGFR;52;mL/min/1.73m2;2025-01-12
eGFR;34;mL/min/1.73m2;2025-07-09
Kreatinin;168,5;umol/L;2025-07-09
Glukoz;11,4;mmol/L;2025-07-09
HbA1c;62;mmol/mol;2025-07-09
Hemoglobin;148;g/L;2025-02-15
Hemoglobin;12,5;g/dL;2025-07-09
Potasyum;45;mmol/L;2025-07-09
BozukSatirEksikSutun;99`;

function formatGender(gender?: string): string {
  if (gender === 'male') return 'Erkek';
  if (gender === 'female') return 'Kadın';
  if (gender === 'other') return 'Diğer';
  return 'Belirtilmemiş';
}

function computeDemoAge(birthDate?: string): number | null {
  if (!birthDate) return null;
  const match = /^(\d{4})-/.exec(birthDate);
  if (!match) return null;
  const year = Number(match[1]);
  if (!Number.isFinite(year) || year < 1900 || year > 2025) return null;
  return 2025 - year;
}

export function EhrInputPanel({
  input,
  normalizedObservations,
  isModified,
  onChange,
  onReset,
}: EhrInputPanelProps) {
  const [isEditMode, setIsEditMode] = useState(false);
  const [editTab, setEditTab] = useState<'form' | 'csv'>('form');
  const [customMedName, setCustomMedName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvSuccessMessage, setCsvSuccessMessage] = useState<string | null>(null);

  const normalizedById = useMemo(() => {
    const map = new Map<string, NormalizedObservation>();
    if (normalizedObservations) {
      for (const obs of normalizedObservations) {
        map.set(obs.id, obs);
      }
    }
    return map;
  }, [normalizedObservations]);

  const age = computeDemoAge(input.patient.birthDate);
  const activeMedCount = input.medications.filter(
    (m) => m.status.toLowerCase() === 'active',
  ).length;

  const handleToggleMedication = (medId: string) => {
    const nextMeds: RawMedication[] = input.medications.map((med) =>
      med.id === medId
        ? { ...med, status: med.status.toLowerCase() === 'active' ? 'stopped' : 'active' }
        : med,
    );
    onChange({ ...input, medications: nextMeds });
  };

  const handleDeleteMedication = (medId: string) => {
    onChange({
      ...input,
      medications: input.medications.filter((m) => m.id !== medId),
    });
  };

  const handleAddMedication = (name: string, dose?: string, frequency?: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const existing = input.medications.find(
      (m) => m.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (existing) {
      handleToggleMedication(existing.id);
      return;
    }

    const newMed: RawMedication = {
      id: `med-custom-${Date.now().toString(36)}-${input.medications.length + 1}`,
      name: trimmed,
      status: 'active',
      dose,
      frequency,
      startDate: '2025-07-01',
    };
    onChange({ ...input, medications: [...input.medications, newMed] });
  };

  const handleObservationFieldChange = (
    obsId: string,
    field: keyof RawLabObservation,
    rawVal: string,
  ) => {
    const nextObs = input.observations.map((obs) => {
      if (obs.id !== obsId) return obs;
      if (field === 'value') {
        const trimmed = rawVal.trim();
        const asNum =
          trimmed !== '' && /^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(trimmed) ? Number(trimmed) : rawVal;
        return { ...obs, value: asNum };
      }
      return { ...obs, [field]: rawVal };
    });
    onChange({ ...input, observations: nextObs });
  };

  const handleAddObservation = () => {
    const nextIdx = input.observations.length + 1;
    const newObs: RawLabObservation = {
      id: `obs-new-${Date.now().toString(36)}-${nextIdx}`,
      parameter: 'eGFR',
      value: 55,
      unit: 'mL/min/1.73m2',
      date: '2025-07-15',
      source: 'Manuel Editör',
    };
    onChange({ ...input, observations: [...input.observations, newObs] });
  };

  const handleDeleteObservation = (obsId: string) => {
    onChange({
      ...input,
      observations: input.observations.filter((o) => o.id !== obsId),
    });
  };

  const handleAnalyzeCsv = () => {
    const { observations, parseErrors } = parseLabCsv(csvText);
    setCsvErrors(parseErrors);

    if (observations.length === 0) {
      setCsvSuccessMessage(null);
      if (parseErrors.length === 0) {
        setCsvErrors(['Ayrıştırılacak geçerli bir CSV satırı bulunamadı.']);
      }
      return;
    }

    onChange({
      ...input,
      observations,
    });
    setCsvSuccessMessage(
      `${observations.length} laboratuvar satırı içe aktarıldı ve canlı analize gönderildi.`,
    );
  };

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white">
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Hasta Kaydı (HBYS)</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {isEditMode
              ? 'Değişiklikler anlık olarak analiz motoruna gönderilir.'
              : 'Salt-okunur poliklinik tahlil ve ilaç özeti.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isModified && (
            <button
              type="button"
              onClick={() => {
                onReset();
                setCsvErrors([]);
                setCsvSuccessMessage(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Sıfırla
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsEditMode((prev) => !prev)}
            aria-pressed={isEditMode}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              isEditMode
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950'
            }`}
          >
            {isEditMode ? (
              <>
                <Eye className="h-3.5 w-3.5" />
                Okuma Modu
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" />
                Veriyi Düzenle / Simüle Et
              </>
            )}
          </button>
        </div>
      </div>

      {/* Patient Identity Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500">
            <UserRound className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">{input.patient.name}</span>
              <span className="font-mono text-[11px] text-slate-400">{input.patient.id}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{age !== null ? `${age} yaş` : 'Yaş belirtilmemiş'}</span>
              <span>·</span>
              <span>{formatGender(input.patient.gender)}</span>
            </div>
          </div>
        </div>

        {isEditMode && (
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/90 p-0.5">
            <button
              type="button"
              onClick={() => setEditTab('form')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                editTab === 'form'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Form
            </button>
            <button
              type="button"
              onClick={() => setEditTab('csv')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                editTab === 'csv'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              CSV Yapıştır
            </button>
          </div>
        )}
      </div>

      {/* READ-ONLY CLINICAL VIEW (Default) */}
      {!isEditMode ? (
        <div className="divide-y divide-slate-200">
          {/* Clean Medication Chips */}
          <div className="px-5 py-4">
            <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <Pill className="h-3.5 w-3.5 text-slate-400" />
              İlaçlar ({activeMedCount} aktif)
            </div>

            {input.medications.length === 0 ? (
              <p className="text-xs text-slate-400">Aktif ilaç kaydı yok.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {input.medications.map((med) => {
                  const isActive = med.status.toLowerCase() === 'active';
                  return (
                    <span
                      key={med.id}
                      className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        isActive
                          ? 'border-slate-200 bg-slate-50/70 font-medium text-slate-800'
                          : 'border-slate-200/70 bg-slate-50/40 text-slate-400 line-through'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isActive ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{med.name}</span>
                      {med.frequency && (
                        <span className="font-mono text-[11px] text-slate-400">
                          {med.frequency}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Clean Read-Only Clinical Lab Table */}
          <div className="px-5 py-4">
            <div className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <FlaskConical className="h-3.5 w-3.5 text-slate-400" />
              Laboratuvar Sonuçları ({input.observations.length})
            </div>

            {input.observations.length === 0 ? (
              <p className="text-xs text-slate-400">Laboratuvar kaydı bulunmuyor.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-400">
                      <th className="pb-2 pr-3 font-medium">Parametre</th>
                      <th className="pb-2 pr-3 text-right font-medium">Sonuç</th>
                      <th className="pb-2 text-right font-medium">Tarih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {input.observations.map((obs) => {
                      const norm = normalizedById.get(obs.id);
                      const isQuarantined = norm?.status === 'QUARANTINED';
                      const isConverted = norm?.status === 'VALID' && norm.unitConverted;

                      return (
                        <tr key={obs.id} className={isQuarantined ? 'bg-rose-50/40' : undefined}>
                          <td className="py-2.5 pr-3 align-top">
                            <div className="font-medium text-slate-900">
                              {norm?.displayName ?? obs.parameter}
                            </div>
                            {norm?.loincCode && (
                              <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                                {norm.loincCode}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 pr-3 text-right align-top">
                            <div
                              className={`font-mono font-semibold ${
                                isQuarantined ? 'text-rose-700 line-through' : 'text-slate-900'
                              }`}
                            >
                              {String(obs.value)}{' '}
                              <span className="font-normal text-slate-500">{obs.unit}</span>
                            </div>

                            {isQuarantined && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700">
                                KARANTİNA
                              </span>
                            )}

                            {isConverted && norm && (
                              <div className="mt-0.5 font-mono text-[10px] font-medium text-indigo-600">
                                → {norm.value} {norm.unit}
                              </div>
                            )}
                          </td>

                          <td className="whitespace-nowrap py-2.5 text-right align-top font-mono text-[11px] text-slate-500">
                            {obs.date}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : editTab === 'form' ? (
        /* EDIT / SIMULATION FORM MODE */
        <div className="flex flex-col divide-y divide-slate-200">
          {/* Medications Editor */}
          <div className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <Pill className="h-3.5 w-3.5 text-indigo-600" />
                İlaç Simülasyonu ({activeMedCount}/{input.medications.length} aktif)
              </div>
            </div>

            {input.medications.length === 0 ? (
              <p className="mb-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Kayıtlı ilaç yok. Aşağıdaki hızlı butonlardan ekleyebilirsiniz.
              </p>
            ) : (
              <div className="mb-3 flex flex-col gap-1.5">
                {input.medications.map((med) => {
                  const isActive = med.status.toLowerCase() === 'active';
                  return (
                    <div
                      key={med.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                        isActive
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-200/70 bg-slate-50/70 text-slate-400'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span
                          className={`font-medium ${
                            isActive ? 'text-slate-900' : 'text-slate-500 line-through'
                          }`}
                        >
                          {med.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleMedication(med.id)}
                          className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                            isActive
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          {isActive ? 'AKTİF' : 'PASİF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMedication(med.id)}
                          aria-label={`${med.name} ilacını sil`}
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Preset quick-add buttons */}
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {PRESET_MEDICATIONS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => handleAddMedication(preset.name, preset.dose, preset.frequency)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Plus className="h-3 w-3" />
                  {preset.name.split(' ')[0]}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddMedication(customMedName);
                setCustomMedName('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={customMedName}
                onChange={(e) => setCustomMedName(e.target.value)}
                placeholder="Özel ilaç adı (ör. Gliklazid 60 mg)..."
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Ekle
              </button>
            </form>
          </div>

          {/* Lab Observations Editor — 2-row non-clipping layout */}
          <div className="p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <FlaskConical className="h-3.5 w-3.5 text-indigo-600" />
                Laboratuvar Editörü ({input.observations.length})
              </div>
              <button
                type="button"
                onClick={handleAddObservation}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Satır Ekle
              </button>
            </div>

            <datalist id="lab-param-suggestions">
              {PARAMETER_SUGGESTIONS.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            <datalist id="lab-unit-suggestions">
              {UNIT_SUGGESTIONS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>

            <div className="flex flex-col gap-2.5">
              {input.observations.map((obs) => {
                const norm = normalizedById.get(obs.id);
                const isQuarantined = norm?.status === 'QUARANTINED';
                const isConverted = norm?.status === 'VALID' && norm.unitConverted;

                return (
                  <div
                    key={obs.id}
                    className={`rounded-lg border p-3 transition-colors ${
                      isQuarantined
                        ? 'border-rose-300 bg-rose-50/40'
                        : isConverted
                          ? 'border-indigo-200 bg-indigo-50/25'
                          : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    {/* Row 1: Parameter + Value + Delete */}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        list="lab-param-suggestions"
                        value={obs.parameter}
                        onChange={(e) =>
                          handleObservationFieldChange(obs.id, 'parameter', e.target.value)
                        }
                        aria-label="Parametre"
                        className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={String(obs.value)}
                        onChange={(e) =>
                          handleObservationFieldChange(obs.id, 'value', e.target.value)
                        }
                        aria-label="Değer"
                        className="w-24 shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteObservation(obs.id)}
                        aria-label={`${obs.parameter} gözlemini sil`}
                        className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Row 2: Unit + Date (plenty of width, zero clipping on desktop & mobile) */}
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        list="lab-unit-suggestions"
                        value={obs.unit}
                        onChange={(e) =>
                          handleObservationFieldChange(obs.id, 'unit', e.target.value)
                        }
                        aria-label="Birim"
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                      />
                      <input
                        type="date"
                        value={obs.date}
                        onChange={(e) =>
                          handleObservationFieldChange(obs.id, 'date', e.target.value)
                        }
                        aria-label="Tarih"
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    {/* Micro status row */}
                    {(isQuarantined || isConverted || norm?.loincCode) && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono text-[10px] text-slate-400">
                          {obs.id}
                          {norm?.loincCode ? ` · LOINC ${norm.loincCode}` : ''}
                        </span>

                        {isQuarantined && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            QUARANTINED
                          </span>
                        )}

                        {isConverted && norm && (
                          <span className="rounded bg-indigo-100/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-700">
                            → {norm.value} {norm.unit}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* CSV PASTE TAB (Inside Edit Mode) */
        <div className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
              <code className="font-mono">parameter,value,unit,date</code> (virgül veya noktalı
              virgül ayraçlı)
            </p>
            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_DIRTY_CSV);
                setCsvErrors([]);
                setCsvSuccessMessage(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
            >
              <Upload className="h-3.5 w-3.5" />
              Örnek Kirli CSV Yükle
            </button>
          </div>

          <textarea
            rows={9}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={`parameter,value,unit,date\neGFR,42,mL/min/1.73m2,2025-07-01\nPotasyum,45,mmol/L,2025-07-01`}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              Noktalı virgül ayracında Türkçe ondalık (<code className="font-mono">4,5</code>)
              desteklenir.
            </span>
            <button
              type="button"
              onClick={handleAnalyzeCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              CSV&apos;yi Analiz Et
            </button>
          </div>

          {csvSuccessMessage && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              {csvSuccessMessage}
            </div>
          )}

          {csvErrors.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                CSV Ayrıştırma Uyarıları ({csvErrors.length} bozuk satır atlandı)
              </div>
              <ul className="list-disc space-y-0.5 pl-4 font-mono text-[11px] text-amber-800">
                {csvErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
