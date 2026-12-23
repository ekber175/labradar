'use client';

import type {
  AnalysisResult,
  AuditStatus,
  BenchmarkCategory,
  PatientInput,
  ValidationBenchmarkReport,
} from '@/engine';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Loader2,
  Play,
  Terminal,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

interface EngineerXRayProps {
  input: PatientInput;
  result: AnalysisResult | null;
}

type XRayTab = 'fhir' | 'audit' | 'benchmark' | 'api';

interface ApiDocsResponse {
  endpoint: string;
  engineVersion: string;
  description: string;
  disclaimer: string;
  methods: { GET: string; POST: string };
  rules: string[];
  supportedLoincCodes: Array<{
    parameter: string;
    displayName: string;
    loincCode: string;
    standardUnit: string;
    quarantineRange: { min: number; max: number; unit: string };
  }>;
}

interface BenchmarkApiResponse extends ValidationBenchmarkReport {
  meta?: {
    engineVersion: string;
    executedAt: string;
  };
}

const CATEGORY_LABELS: Record<BenchmarkCategory | 'ALL', string> = {
  ALL: 'Tümü',
  RULE_BOUNDARY: 'Kural Sınırları',
  LONGITUDINAL_TREND: 'Trend Pencereleri',
  UNIT_CONVERSION: 'Birim Dönüşümü',
  QUARANTINE_HYGIENE: 'Karantina',
  NOISE_SUPPRESSION: 'Alarm Bastırma',
  MULTI_RULE: 'Çoklu Kural',
};

function getAuditBadgeClass(status: AuditStatus, severity: string): string {
  if (status === 'TRIGGERED') {
    return severity === 'CRITICAL'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : 'border-amber-200 bg-amber-50 text-amber-800';
  }
  if (status === 'SUPPRESSED') {
    return 'border-indigo-200 bg-indigo-50 text-indigo-700';
  }
  if (status === 'NOT_TRIGGERED') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  return 'border-slate-200 bg-slate-100 text-slate-600';
}

export function EngineerXRay({ input, result }: EngineerXRayProps) {
  const [activeTab, setActiveTab] = useState<XRayTab>('fhir');
  const [copiedFhir, setCopiedFhir] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const [benchmarkData, setBenchmarkData] = useState<BenchmarkApiResponse | null>(null);
  const [benchmarkLoading, setBenchmarkLoading] = useState(false);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<BenchmarkCategory | 'ALL'>('ALL');

  const [apiDocs, setApiDocs] = useState<ApiDocsResponse | null>(null);
  const [apiDocsLoading, setApiDocsLoading] = useState(false);

  const runBenchmark = useCallback(async () => {
    setBenchmarkLoading(true);
    setBenchmarkError(null);
    try {
      const res = await fetch('/api/benchmark', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as BenchmarkApiResponse;
      setBenchmarkData(data);
    } catch {
      setBenchmarkError('Benchmark uç noktasına (/api/benchmark) ulaşılamadı.');
    } finally {
      setBenchmarkLoading(false);
    }
  }, []);

  const fetchApiDocs = useCallback(async () => {
    setApiDocsLoading(true);
    try {
      const res = await fetch('/api/analyze', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as ApiDocsResponse;
        setApiDocs(data);
      }
    } finally {
      setApiDocsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'benchmark' && !benchmarkData && !benchmarkLoading) {
      void runBenchmark();
    }
    if (activeTab === 'api' && !apiDocs && !apiDocsLoading) {
      void fetchApiDocs();
    }
  }, [activeTab, benchmarkData, benchmarkLoading, runBenchmark, apiDocs, apiDocsLoading, fetchApiDocs]);

  const fhirStats = useMemo(() => {
    if (!result) return { patient: 0, observation: 0, medicationRequest: 0 };
    let patient = 0;
    let observation = 0;
    let medicationRequest = 0;
    for (const entry of result.fhirBundle.entry) {
      if (entry.resource.resourceType === 'Patient') patient += 1;
      else if (entry.resource.resourceType === 'Observation') observation += 1;
      else if (entry.resource.resourceType === 'MedicationRequest') medicationRequest += 1;
    }
    return { patient, observation, medicationRequest };
  }, [result]);

  const fhirJson = useMemo(() => {
    if (!result) return '';
    return JSON.stringify(result.fhirBundle, null, 2);
  }, [result]);

  const liveCurlCommand = useMemo(() => {
    const escapedJson = JSON.stringify(input, null, 2).replace(/'/g, "'\\''");
    return `curl -X POST http://localhost:3000/api/analyze \\\n  -H "Content-Type: application/json" \\\n  -d '${escapedJson}'`;
  }, [input]);

  const filteredScenarios = useMemo(() => {
    if (!benchmarkData) return [];
    if (selectedCategory === 'ALL') return benchmarkData.scenarios;
    return benchmarkData.scenarios.filter((s) => s.category === selectedCategory);
  }, [benchmarkData, selectedCategory]);

  const handleCopy = async (text: string, which: 'fhir' | 'curl') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for restricted clipboard contexts
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        // Ignore if unavailable
      }
    }

    if (which === 'fhir') {
      setCopiedFhir(true);
      setTimeout(() => setCopiedFhir(false), 1800);
    } else {
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1800);
    }
  };

  const handleDownloadFhirJson = () => {
    if (!fhirJson || !result) return;
    const blob = new Blob([fhirJson], { type: 'application/fhir+json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `labradar-fhir-${result.patient.id}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label="Mühendis X-Ray Konsolu"
      className="rounded-xl border border-slate-200 bg-white"
    >
      {/* Header + 4 Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Mühendis X-Ray Konsolu</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            HL7 FHIR R4 kaynakları, 7 kurallı deterministik denetim izi, 24 senaryolu canlı doğrulama ve REST API
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('fhir')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'fhir'
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileJson className="h-3.5 w-3.5" />
            HL7 FHIR R4 Bundle
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'audit'
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Denetim İzi (Audit Trail)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('benchmark')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'benchmark'
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Canlı Doğrulama Matrisi
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('api')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'api'
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            REST API & Entegrasyon
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="p-5">
        {/* TAB A: HL7 FHIR R4 Bundle */}
        {activeTab === 'fhir' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700">
                  Bundle · collection
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
                  Patient: {fhirStats.patient}
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
                  Observation (LOINC): {fhirStats.observation}
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
                  MedicationRequest: {fhirStats.medicationRequest}
                </span>
                {result && result.dataQuality.quarantinedCount > 0 && (
                  <span className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">
                    Hariç Tutulan Karantina: {result.dataQuality.quarantinedCount}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!fhirJson}
                  onClick={handleDownloadFhirJson}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  FHIR JSON İndir (.json)
                </button>

                <button
                  type="button"
                  disabled={!fhirJson}
                  onClick={() => void handleCopy(fhirJson, 'fhir')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {copiedFhir ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Kopyalandı
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      JSON Kopyala
                    </>
                  )}
                </button>
              </div>
            </div>

            <pre className="max-h-[480px] overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {fhirJson || '// HL7 FHIR R4 Bundle bekleniyor...'}
            </pre>
          </div>
        )}

        {/* TAB B: Denetim İzi (Audit Trail) */}
        {activeTab === 'audit' && (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Kural ID</th>
                  <th className="px-3 py-2.5">Durum</th>
                  <th className="px-3 py-2.5">Hesaplanan Değer</th>
                  <th className="px-3 py-2.5">Eşik / Koşul</th>
                  <th className="px-3 py-2.5">Kanıt ID&apos;leri</th>
                  <th className="px-3 py-2.5">Kılavuz</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {result?.auditLog.map((entry) => (
                  <tr key={entry.ruleId} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-3 py-2.5 align-top">
                      <div className="font-mono font-semibold text-slate-900">{entry.ruleId}</div>
                      <div className="mt-0.5 max-w-xs whitespace-normal text-[11px] text-slate-500">
                        {entry.reason}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 align-top">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${getAuditBadgeClass(
                          entry.status,
                          entry.severity,
                        )}`}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top font-mono text-slate-800">
                      {entry.computedMetric ? (
                        <span>
                          {String(entry.computedMetric.value ?? '—')}{' '}
                          {entry.computedMetric.unit ?? ''}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="max-w-xs px-3 py-2.5 align-top text-slate-600">
                      {entry.threshold}
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      {entry.evidenceObservationIds.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {entry.evidenceObservationIds.map((id) => (
                            <span
                              key={id}
                              className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-indigo-700"
                            >
                              {id}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="font-mono text-slate-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 align-top text-slate-700">
                      {entry.guidelineRef}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB C: Canlı Doğrulama Matrisi (Benchmark) */}
        {activeTab === 'benchmark' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-600">
                <code className="font-mono text-indigo-700">GET /api/benchmark</code> üzerinden tüm
                deterministik sınır ve hijyen senaryoları canlı doğrulanır.
                {benchmarkData?.meta?.executedAt && (
                  <span className="ml-2 font-mono text-[11px] text-slate-400">
                    Son çalışma: {benchmarkData.meta.executedAt}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={benchmarkLoading}
                onClick={() => void runBenchmark()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {benchmarkLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Benchmark&apos;ı Yeniden Çalıştır
              </button>
            </div>

            {benchmarkError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {benchmarkError}
              </div>
            )}

            {benchmarkData && (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                      Başarı Oranı
                    </div>
                    <div className="mt-1 font-mono text-2xl font-bold text-emerald-700">
                      %{benchmarkData.summary.passRate}
                    </div>
                    <div className="font-mono text-[11px] text-emerald-700/80">
                      {benchmarkData.summary.passed} / {benchmarkData.summary.total} senaryo geçti
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      Yanlış Alarm (FP)
                    </div>
                    <div
                      className={`mt-1 font-mono text-2xl font-bold ${
                        benchmarkData.summary.falsePositives === 0
                          ? 'text-emerald-700'
                          : 'text-rose-600'
                      }`}
                    >
                      {benchmarkData.summary.falsePositives}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Beklenmeyen CRITICAL/WARNING sayısı
                    </div>
                  </div>

                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-800">
                      Karantina Yakalama
                    </div>
                    <div className="mt-1 font-mono text-2xl font-bold text-indigo-700">
                      %{benchmarkData.summary.quarantineCatchRate}
                    </div>
                    <div className="text-[11px] text-indigo-700/80">
                      Sınır dışı ölçüm izolasyon oranı
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      Toplam Süre
                    </div>
                    <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                      {benchmarkData.summary.totalDurationMs.toFixed(2)}{' '}
                      <span className="text-sm font-normal text-slate-500">ms</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {benchmarkData.summary.total} uçtan uca deterministik analiz
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(CATEGORY_LABELS) as Array<BenchmarkCategory | 'ALL'>).map(
                    (cat) => {
                      const isSelected = selectedCategory === cat;
                      const count =
                        cat === 'ALL'
                          ? benchmarkData.scenarios.length
                          : benchmarkData.scenarios.filter((s) => s.category === cat).length;

                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            isSelected
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {CATEGORY_LABELS[cat]}{' '}
                          <span className="font-mono text-[10px] opacity-75">({count})</span>
                        </button>
                      );
                    },
                  )}
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-3 py-2">ID</th>
                        <th className="px-3 py-2">Kategori</th>
                        <th className="px-3 py-2">Senaryo</th>
                        <th className="px-3 py-2">Beklenen</th>
                        <th className="px-3 py-2">Gerçekleşen</th>
                        <th className="px-3 py-2 text-right">Süre</th>
                        <th className="px-3 py-2 text-right">Sonuç</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {filteredScenarios.map((scenario) => (
                        <tr key={scenario.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-slate-700">
                            {scenario.id}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                              {CATEGORY_LABELS[scenario.category]}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {scenario.name}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{scenario.expectedSummary}</td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                            {scenario.actualSummary}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[11px] text-slate-500">
                            {scenario.durationMs.toFixed(2)} ms
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            {scenario.passed ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                PASS
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-700">
                                <XCircle className="h-3 w-3" />
                                FAIL
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB D: REST API & Entegrasyon */}
        {activeTab === 'api' && (
          <div className="space-y-4">
            {/* 1-Line HBYS iframe / Sidepanel Embed Preview URL */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/40 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-indigo-950">HBYS / iframe Gömülü Yan Panel:</span>
                <code className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-indigo-700 ring-1 ring-inset ring-indigo-200">
                  /?embed=sidepanel
                </code>
              </div>
              <a
                href="/?embed=sidepanel"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:text-indigo-900"
              >
                Önizle
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Canlı <code className="font-mono text-indigo-700">POST /api/analyze</code>{' '}
                    İsteği (Aktif Hasta Gövdesi)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Düzenleme modunda yaptığınız değişiklikler bu{' '}
                    <code className="font-mono">curl</code> komutuna anlık yansır.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopy(liveCurlCommand, 'curl')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedCurl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Kopyalandı
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      curl Kopyala
                    </>
                  )}
                </button>
              </div>

              <pre className="max-h-72 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-200">
                {liveCurlCommand}
              </pre>
            </div>

            {/* GET /api/analyze Live Documentation */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  <code className="font-mono text-indigo-700">GET /api/analyze</code> — Uç Nokta
                  Dokümantasyonu ve Desteklenen LOINC Sözlüğü
                </h3>
                {apiDocs && (
                  <span className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600">
                    engine v{apiDocs.engineVersion}
                  </span>
                )}
              </div>

              {apiDocsLoading ? (
                <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Dokümantasyon yükleniyor...
                </div>
              ) : apiDocs ? (
                <div className="mt-3 space-y-3">
                  <p className="text-xs text-slate-600">{apiDocs.description}</p>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                        GET
                      </span>
                      <span className="ml-2 font-mono text-slate-800">{apiDocs.endpoint}</span>
                      <p className="mt-1 text-[11px] text-slate-500">{apiDocs.methods.GET}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
                      <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800">
                        POST
                      </span>
                      <span className="ml-2 font-mono text-slate-800">{apiDocs.endpoint}</span>
                      <p className="mt-1 text-[11px] text-slate-500">{apiDocs.methods.POST}</p>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Parametre</th>
                          <th className="px-3 py-2">LOINC</th>
                          <th className="px-3 py-2">Standart Birim</th>
                          <th className="px-3 py-2">Fizyolojik Geçerlilik Sınırı</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {apiDocs.supportedLoincCodes.map((item) => (
                          <tr key={item.loincCode}>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {item.displayName}
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-indigo-700">
                              {item.loincCode}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-700">
                              {item.standardUnit}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-600">
                              [{item.quarantineRange.min} – {item.quarantineRange.max}]{' '}
                              {item.quarantineRange.unit}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
