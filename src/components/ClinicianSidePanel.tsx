'use client';

import type { AnalysisResult, ClinicalAlert, NormalizedObservation } from '@/engine';
import {
  AlertOctagon,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Filter,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { TrendChart } from './TrendChart';

interface ApiErrorPayload {
  message: string;
  fieldErrors?: Array<{ path: string; code: string; message: string }>;
}

interface ClinicianSidePanelProps {
  result: AnalysisResult | null;
  durationMs: number | null;
  isLoading: boolean;
  apiError: ApiErrorPayload | null;
  embedMode?: boolean;
}

function buildHbysPlainTextNote(
  result: AnalysisResult,
  actionableAlerts: ClinicalAlert[],
  suppressedAlerts: ClinicalAlert[],
  obsMap: Map<string, NormalizedObservation>,
): string {
  const lines: string[] = [];
  lines.push(`LabRadar CDS Poliklinik Notu — ${result.patient.name} (${result.patient.id})`);
  lines.push('---');

  if (actionableAlerts.length === 0) {
    lines.push('Aktif klinik uyarı yok (ekran temiz).');
  } else {
    for (const alert of actionableAlerts) {
      const severityLabel = alert.severity === 'CRITICAL' ? 'KRİTİK' : 'UYARI';
      const metricText = `${alert.computedMetric.label}: ${String(alert.computedMetric.value ?? '-')}${
        alert.computedMetric.unit ? ` ${alert.computedMetric.unit}` : ''
      }`;
      const evidenceParts = alert.evidenceObservationIds.map((id) => {
        const obs = obsMap.get(id);
        return obs
          ? `${obs.effectiveDateTime ?? obs.rawDate} (${obs.displayName}: ${obs.value} ${obs.unit}, ${id})`
          : id;
      });

      lines.push(`[${severityLabel}] ${alert.title}`);
      lines.push(`  • ${metricText}`);
      lines.push(`  • Kılavuz: ${alert.guidelineRef} (${alert.ruleId})`);
      if (evidenceParts.length > 0) {
        lines.push(`  • Kanıt: ${evidenceParts.join('; ')}`);
      }
    }
  }

  if (suppressedAlerts.length > 0) {
    lines.push(
      `Bastırılan düşük öncelikli sapma: ${suppressedAlerts.length} kayıt (alarm yorgunluğu önleme).`,
    );
  }

  if (result.dataQuality.quarantinedCount > 0) {
    const qList = result.dataQuality.issues
      .map((q) => `${q.parameter} ${String(q.rawValue)} ${q.rawUnit} (${q.rawDate})`)
      .join(', ');
    lines.push(`Karantinaya alınan hatalı ölçüm (${result.dataQuality.quarantinedCount}): ${qList}`);
  }

  lines.push('---');
  lines.push(`Not: ${result.disclaimer}`);
  return lines.join('\n');
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to textarea copy below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function ClinicalAlertCard({
  alert,
  obsMap,
}: {
  alert: ClinicalAlert;
  obsMap: Map<string, NormalizedObservation>;
}) {
  const [expanded, setExpanded] = useState(false);
  const isCritical = alert.severity === 'CRITICAL';

  return (
    <article
      className={`rounded-xl border border-slate-200 border-l-4 bg-white p-5 transition-colors ${
        isCritical ? 'border-l-rose-500' : 'border-l-amber-500'
      }`}
    >
      {/* Top row: Single calm badge + Prominent Computed Metric */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <span
            className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tracking-tight ${
              isCritical
                ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200'
                : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
            }`}
          >
            {isCritical ? 'KRİTİK' : 'UYARI'}
          </span>

          <h3 className="mt-2 text-[15px] font-semibold leading-snug text-slate-900">
            {alert.title}
          </h3>
        </div>

        <div className="shrink-0 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-right">
          <div className="text-[10px] font-medium text-slate-500">
            {alert.computedMetric.label}
          </div>
          <div
            className={`mt-0.5 font-mono text-base font-bold ${
              isCritical ? 'text-rose-700' : 'text-amber-800'
            }`}
          >
            {String(alert.computedMetric.value ?? '—')}{' '}
            {alert.computedMetric.unit && (
              <span className="text-xs font-normal text-slate-500">
                {alert.computedMetric.unit}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 1-2 line clinical summary */}
      <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{alert.summary}</p>

      {/* Progressive Disclosure: Evidence & Guideline Details */}
      <div className="mt-3.5 border-t border-slate-100 pt-2.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
          Kanıt ve Kılavuz Detayı
        </button>

        {expanded && (
          <div className="mt-3 space-y-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                Kılavuz: {alert.guidelineRef}
              </span>
              <span className="font-mono text-[11px] text-slate-500">{alert.ruleId}</span>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-medium text-slate-500">
                Kanıt Gözlemleri
              </div>
              <div className="flex flex-wrap gap-1.5">
                {alert.evidenceObservationIds.map((obsId) => {
                  const obs = obsMap.get(obsId);
                  return (
                    <span
                      key={obsId}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700"
                    >
                      <span className="font-semibold text-indigo-700">{obsId}</span>
                      {obs && (
                        <span className="text-slate-500">
                          {obs.effectiveDateTime} · {obs.value} {obs.unit}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

export function ClinicianSidePanel({
  result,
  durationMs,
  isLoading,
  apiError,
  embedMode = false,
}: ClinicianSidePanelProps) {
  const [showSuppressed, setShowSuppressed] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);

  const obsMap = useMemo(() => {
    const map = new Map<string, NormalizedObservation>();
    if (result) {
      for (const obs of result.normalizedObservations) {
        map.set(obs.id, obs);
      }
    }
    return map;
  }, [result]);

  const actionableAlerts = useMemo(() => {
    if (!result) return [];
    return result.alerts
      .filter((a) => a.severity === 'CRITICAL' || a.severity === 'WARNING')
      .sort((a, b) => {
        if (a.severity === b.severity) return 0;
        return a.severity === 'CRITICAL' ? -1 : 1;
      });
  }, [result]);

  const suppressedAlerts = useMemo(() => {
    if (!result) return [];
    return result.alerts.filter((a) => a.severity === 'SUPPRESSED');
  }, [result]);

  const handleCopyHbysNote = async () => {
    if (!result) return;
    const note = buildHbysPlainTextNote(result, actionableAlerts, suppressedAlerts, obsMap);
    await copyTextToClipboard(note);
    setCopiedNote(true);
    setTimeout(() => setCopiedNote(false), 2000);
  };

  return (
    <div className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-5">
      {/* Side Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              HBYS Karar Destek Yan Paneli
            </h2>
            {embedMode && (
              <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700">
                SMART on FHIR Embed
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {result && embedMode && (
              <>
                <span className="font-medium text-slate-700">{result.patient.name}</span>
                <span>·</span>
              </>
            )}
            <span>Deterministik kılavuz değerlendirmesi</span>
            {isLoading ? (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-indigo-600">
                · <Loader2 className="h-3 w-3 animate-spin" /> hesaplanıyor
              </span>
            ) : (
              durationMs !== null && (
                <span className="font-mono text-[11px] text-slate-400">
                  · {durationMs.toFixed(2)} ms
                </span>
              )
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={!result}
          onClick={() => void handleCopyHbysNote()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50"
        >
          {copiedNote ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              Kopyalandı
            </>
          ) : (
            <>
              <ClipboardCopy className="h-3.5 w-3.5 text-slate-500" />
              HBYS Notu Kopyala
            </>
          )}
        </button>
      </div>

      {/* API Error Banner */}
      {apiError && (
        <div className="rounded-xl border border-rose-200 border-l-4 border-l-rose-500 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-800">
            <AlertOctagon className="h-4 w-4 text-rose-600" />
            İstek Doğrulama Hatası: {apiError.message}
          </div>
          {apiError.fieldErrors && apiError.fieldErrors.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 font-mono text-[11px] text-rose-700">
              {apiError.fieldErrors.map((err, idx) => (
                <li key={idx}>
                  {err.path}: {err.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!result ? (
        <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
          Klinik değerlendirme yükleniyor...
        </div>
      ) : (
        <>
          {/* Clinical Alerts or Calm Clean-Screen State */}
          <div className="flex flex-col gap-3.5">
            {actionableAlerts.length > 0 ? (
              actionableAlerts.map((alert) => (
                <ClinicalAlertCard key={alert.ruleId} alert={alert} obsMap={obsMap} />
              ))
            ) : (
              <div className="rounded-xl border border-slate-200 border-l-4 border-l-emerald-500 bg-white p-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <h3 className="text-[15px] font-semibold text-slate-900">
                      Aktif Klinik Uyarı Yok — Ekran Temiz
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      Tüm 7 deterministik kural değerlendirildi; kritik eşik sapması, ilaç–lab
                      çakışması veya riskli boylamasına düşüş saptanmadı.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Collapsible Suppressed Alert Fatigue Info */}
            {suppressedAlerts.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setShowSuppressed((prev) => !prev)}
                  aria-expanded={showSuppressed}
                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-slate-600 transition-colors hover:text-slate-950"
                >
                  <span className="inline-flex items-center gap-2">
                    <Filter className="h-3.5 w-3.5 text-slate-400" />
                    Alarm yorgunluğunu önlemek için{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {suppressedAlerts.length}
                    </span>{' '}
                    düşük öncelikli sapma bastırıldı
                  </span>
                  {showSuppressed ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {showSuppressed && (
                  <div className="space-y-2 border-t border-slate-200 px-4 py-3">
                    {suppressedAlerts.map((alert) => (
                      <div
                        key={alert.ruleId}
                        className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-indigo-700">
                            {alert.ruleId} · SUPPRESSED
                          </span>
                          <span className="text-[11px] text-slate-500">{alert.guidelineRef}</span>
                        </div>
                        <p className="mt-1.5 text-slate-600">{alert.summary}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-500">
                          {alert.evidenceObservationIds.map((id) => (
                            <span
                              key={id}
                              className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5"
                            >
                              {id}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Data Hygiene & Quarantine Shield (Separate from clinical alerts) */}
          {(result.dataQuality.quarantinedCount > 0 || result.dataQuality.convertedCount > 0) && (
            <section
              aria-label="Veri Hijyeni ve Karantina Kalkanı"
              className="rounded-xl border border-slate-200 border-l-4 border-l-indigo-500 bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Veri Hijyeni & Karantina Kalkanı
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  {result.dataQuality.quarantinedCount > 0 &&
                    `${result.dataQuality.quarantinedCount} karantina`}
                  {result.dataQuality.quarantinedCount > 0 &&
                    result.dataQuality.convertedCount > 0 &&
                    ' · '}
                  {result.dataQuality.convertedCount > 0 &&
                    `${result.dataQuality.convertedCount} birim dönüşümü`}
                </span>
              </div>

              {result.dataQuality.issues.length > 0 && (
                <div className="mt-3 space-y-2">
                  {result.dataQuality.issues.map((issue) => (
                    <div
                      key={issue.observationId}
                      className="rounded-lg border border-rose-200/80 bg-rose-50/40 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-semibold text-rose-900">
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                          <span>{issue.parameter}</span>
                          <span className="font-mono text-rose-700">
                            {String(issue.rawValue)} {issue.rawUnit}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] font-semibold text-rose-700">
                          QUARANTINED · {issue.observationId}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700">{issue.reason}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Ölçüm silinmedi; ancak FHIR Bundle ve klinik kural motoru dışında izole
                        edildi.
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {result.dataQuality.conversions.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    Standart Birime Dönüştürülen Ölçümler
                  </div>
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200/80 bg-slate-50/50">
                    {result.dataQuality.conversions.map((conv) => (
                      <div
                        key={conv.observationId}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 font-mono text-[11px]"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 text-slate-800">
                          <span className="text-slate-400">{conv.loincCode}</span>
                          <span className="text-slate-500">
                            {conv.rawValue} {conv.rawUnit}
                          </span>
                          <ArrowRight className="h-3 w-3 text-indigo-500" />
                          <span className="font-semibold text-indigo-700">
                            {conv.normalizedValue} {conv.normalizedUnit}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">{conv.formula}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Longitudinal Trend Chart */}
          <TrendChart
            validObservations={result.validObservations}
            patientGender={result.patient.gender}
          />

          {/* Single Calm Panel-Level Disclaimer Footnote */}
          <p className="border-t border-slate-100 pt-3 text-xs text-slate-400">
            {result.disclaimer}
          </p>
        </>
      )}
    </div>
  );
}
