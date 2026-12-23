'use client';

import type { DemoCase } from '@/data/demoCases';

interface CaseSelectorProps {
  cases: DemoCase[];
  activeCaseId: string;
  onSelectCase: (demoCase: DemoCase) => void;
}

const SHORT_LABELS: Record<string, { label: string; dotClass: string }> = {
  'case-1-renal-drug': {
    label: 'İlaç–Böbrek Çakışması',
    dotClass: 'bg-rose-500',
  },
  'case-2-silent-trend': {
    label: 'Sessiz Hgb Düşüşü',
    dotClass: 'bg-amber-500',
  },
  'case-3-dirty-units': {
    label: 'Kirli Birim & Karantina',
    dotClass: 'bg-indigo-500',
  },
  'case-4-alert-fatigue': {
    label: 'Alarm Bastırma',
    dotClass: 'bg-emerald-500',
  },
};

export function CaseSelector({ cases, activeCaseId, onSelectCase }: CaseSelectorProps) {
  const activeCase = cases.find((c) => c.id === activeCaseId) ?? cases[0];

  return (
    <section aria-label="Demo Vaka Seçici" className="w-full space-y-2.5">
      {/* Compact Single-Row Horizontal Case Tabs */}
      <div
        role="tablist"
        aria-label="Sentetik Demo Vakaları"
        className="flex flex-wrap items-center gap-2"
      >
        {cases.map((demo, index) => {
          const isActive = demo.id === activeCaseId;
          const meta = SHORT_LABELS[demo.id] ?? {
            label: demo.title,
            dotClass: 'bg-slate-400',
          };

          return (
            <button
              key={demo.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectCase(demo)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? 'border-slate-900 bg-slate-900 text-white shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950'
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isActive ? meta.dotClass : `${meta.dotClass} opacity-75`
                }`}
                aria-hidden="true"
              />
              <span className="font-mono text-[11px] opacity-65">0{index + 1}</span>
              <span className="whitespace-nowrap">{meta.label}</span>
            </button>
          );
        })}
      </div>

      {/* Subtle Single-Line Clinical Story Strip */}
      {activeCase && (
        <div className="flex items-center gap-2.5 rounded-lg border border-slate-200/90 bg-white px-3.5 py-2 text-xs text-slate-600">
          <span className="shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Özet
          </span>
          <span className="h-3.5 w-px shrink-0 bg-slate-200" aria-hidden="true" />
          <p className="min-w-0 truncate text-slate-700" title={activeCase.clinicalStory}>
            {activeCase.clinicalStory}
          </p>
        </div>
      )}
    </section>
  );
}
