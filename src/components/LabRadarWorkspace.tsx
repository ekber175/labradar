'use client';

import { DEMO_CASES, getDemoCaseById, type DemoCase } from '@/data/demoCases';
import type { AnalysisResult, PatientInput } from '@/engine';
import { Code2, Stethoscope } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CaseSelector } from './CaseSelector';
import { ClinicianSidePanel } from './ClinicianSidePanel';
import { EhrInputPanel } from './EhrInputPanel';
import { EngineerXRay } from './EngineerXRay';

interface AnalyzeApiSuccess {
  ok: true;
  meta: {
    engineVersion: string;
    processedAt: string;
    durationMs: number;
  };
  result: AnalysisResult;
}

interface AnalyzeApiError {
  ok: false;
  error: string;
  message: string;
  fieldErrors?: Array<{ path: string; code: string; message: string }>;
}

type WorkspaceView = 'clinician' | 'xray';

function clonePatientInput(input: PatientInput): PatientInput {
  return {
    patient: { ...input.patient },
    medications: input.medications.map((m) => ({ ...m })),
    observations: input.observations.map((o) => ({ ...o })),
  };
}

function LabRadarLogo() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 text-slate-900"
    >
      <circle cx="14" cy="14" r="12" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.22" />
      <circle cx="14" cy="14" r="7.5" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.4" />
      <path
        d="M4.5 14H9.2L11.4 9.5L14.2 18.5L16.8 12.2L18.4 14H23.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LabRadarWorkspace() {
  const searchParams = useSearchParams();
  const isEmbedSidepanel = searchParams.get('embed') === 'sidepanel';
  const requestedCaseId = searchParams.get('case');

  const initialCase = (requestedCaseId ? getDemoCaseById(requestedCaseId) : undefined) ?? DEMO_CASES[0];

  const [activeView, setActiveView] = useState<WorkspaceView>('clinician');
  const [activeCase, setActiveCase] = useState<DemoCase>(initialCase);
  const [patientInput, setPatientInput] = useState<PatientInput>(() =>
    clonePatientInput(initialCase.input),
  );
  const [isModified, setIsModified] = useState(false);

  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<{
    message: string;
    fieldErrors?: Array<{ path: string; code: string; message: string }>;
  } | null>(null);

  const immediateTriggerRef = useRef(true);

  useEffect(() => {
    const controller = new AbortController();
    const delay = immediateTriggerRef.current ? 0 : 250;
    immediateTriggerRef.current = false;

    const timer = setTimeout(async () => {
      setIsLoading(true);
      setApiError(null);
      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patientInput),
          signal: controller.signal,
        });

        const payload = (await res.json()) as AnalyzeApiSuccess | AnalyzeApiError;

        if (!res.ok || !payload.ok) {
          const errPayload = payload as AnalyzeApiError;
          setApiError({
            message: errPayload.message || `HTTP ${res.status}`,
            fieldErrors: errPayload.fieldErrors,
          });
          return;
        }

        setAnalysisResult(payload.result);
        setDurationMs(payload.meta.durationMs);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setApiError({
          message: 'Analiz sunucusuna (/api/analyze) bağlanılamadı.',
        });
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [patientInput]);

  const handleSelectCase = (demoCase: DemoCase) => {
    immediateTriggerRef.current = true;
    setActiveCase(demoCase);
    setPatientInput(clonePatientInput(demoCase.input));
    setIsModified(false);
  };

  const handleInputChange = (next: PatientInput) => {
    setPatientInput(next);
    setIsModified(true);
  };

  const handleResetCase = () => {
    immediateTriggerRef.current = true;
    setPatientInput(clonePatientInput(activeCase.input));
    setIsModified(false);
  };

  // External HBYS / iframe sidepanel embed mode (?embed=sidepanel)
  if (isEmbedSidepanel) {
    return (
      <main className="min-h-screen w-full bg-slate-50 p-3 sm:p-4">
        <ClinicianSidePanel
          result={analysisResult}
          durationMs={durationMs}
          isLoading={isLoading}
          apiError={apiError}
          embedMode
        />
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Calm Corporate Clinical Header with 2-Way View Switcher */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
                <LabRadarLogo />
              </div>
              <span className="text-base font-bold tracking-tight text-slate-950">LabRadar</span>
            </div>

            <span className="hidden rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 md:inline-block">
              Deterministik HL7 FHIR Klinik Karar Destek Prototipi · Tanı Koymaz
            </span>
          </div>

          {/* 2-Way View Toggle: Hekim Görünümü vs Mühendis X-Ray */}
          <div
            role="tablist"
            aria-label="Görünüm Modu"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'clinician'}
              onClick={() => setActiveView('clinician')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeView === 'clinician'
                  ? 'bg-white text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Stethoscope className="h-3.5 w-3.5" />
              Hekim Görünümü
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'xray'}
              onClick={() => setActiveView('xray')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeView === 'xray'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              Mühendis X-Ray
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto flex max-w-[1380px] flex-col gap-5 px-4 py-5 sm:px-6">
        {/* Compact Horizontal Case Strip + Single-Line Clinical Story */}
        <CaseSelector
          cases={DEMO_CASES}
          activeCaseId={activeCase.id}
          onSelectCase={handleSelectCase}
        />

        {activeView === 'clinician' ? (
          /* Clinician View: Calm Split Workspace (Left Read-Only/Edit EHR + Right Clinician Side Panel) */
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <EhrInputPanel
                input={patientInput}
                normalizedObservations={analysisResult?.normalizedObservations}
                isModified={isModified}
                onChange={handleInputChange}
                onReset={handleResetCase}
              />
            </div>

            <div className="lg:col-span-7">
              <ClinicianSidePanel
                result={analysisResult}
                durationMs={durationMs}
                isLoading={isLoading}
                apiError={apiError}
              />
            </div>
          </div>
        ) : (
          /* Engineer X-Ray View: Full-Width FHIR, Audit Trail, Benchmark, REST API */
          <EngineerXRay input={patientInput} result={analysisResult} />
        )}
      </main>
    </div>
  );
}
