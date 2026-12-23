'use client';

import type { LabParameterKey, NormalizedObservation } from '@/engine';
import { Activity } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface TrendChartProps {
  validObservations: NormalizedObservation[];
  patientGender?: 'male' | 'female' | 'other' | 'unknown';
}

interface TrendPoint {
  id: string;
  date: string;
  value: number;
  unit: string;
  rawInfo: string;
}

interface ParameterSeries {
  key: LabParameterKey;
  displayName: string;
  loincCode: string;
  unit: string;
  points: TrendPoint[];
}

const PRIORITY_ORDER: LabParameterKey[] = [
  'hemoglobin',
  'egfr',
  'potassium',
  'creatinine',
  'glucose',
  'hba1c',
  'alt',
];

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: TrendPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <div className="font-mono text-[11px] text-slate-500">{point.date}</div>
      <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
        {point.value} <span className="text-xs font-normal text-slate-500">{point.unit}</span>
      </div>
      <div className="mt-1 font-mono text-[10px] text-slate-400">ID: {point.id}</div>
      {point.rawInfo && (
        <div className="mt-0.5 font-mono text-[10px] text-indigo-600">{point.rawInfo}</div>
      )}
    </div>
  );
}

export function TrendChart({ validObservations, patientGender = 'male' }: TrendChartProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const seriesList = useMemo<ParameterSeries[]>(() => {
    const grouped = new Map<LabParameterKey, NormalizedObservation[]>();

    for (const obs of validObservations) {
      if (
        obs.status !== 'VALID' ||
        !obs.parameterKey ||
        obs.value === null ||
        !obs.unit ||
        !obs.effectiveDateTime ||
        obs.dateMs === null
      ) {
        continue;
      }
      const list = grouped.get(obs.parameterKey) ?? [];
      list.push(obs);
      grouped.set(obs.parameterKey, list);
    }

    const result: ParameterSeries[] = [];
    for (const key of PRIORITY_ORDER) {
      const list = grouped.get(key);
      if (!list || list.length < 2) continue;
      const sorted = [...list].sort((a, b) => (a.dateMs ?? 0) - (b.dateMs ?? 0));
      const first = sorted[0];
      result.push({
        key,
        displayName: first.displayName,
        loincCode: first.loincCode ?? '',
        unit: first.unit ?? '',
        points: sorted.map((obs) => ({
          id: obs.id,
          date: obs.effectiveDateTime ?? '',
          value: obs.value ?? 0,
          unit: obs.unit ?? '',
          rawInfo: obs.unitConverted
            ? `Ham: ${obs.rawValue} ${obs.rawUnit} (${obs.conversionFormula ?? 'dönüştürüldü'})`
            : '',
        })),
      });
    }

    return result;
  }, [validObservations]);

  const [selectedKey, setSelectedKey] = useState<LabParameterKey | null>(null);

  const activeSeries = useMemo(() => {
    if (seriesList.length === 0) return null;
    if (selectedKey) {
      const found = seriesList.find((s) => s.key === selectedKey);
      if (found) return found;
    }
    return seriesList[0];
  }, [seriesList, selectedKey]);

  if (!activeSeries) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <Activity className="h-4 w-4 text-slate-400" />
          Boylamasına Trend Grafiği
        </div>
        <p className="mt-1.5 text-xs text-slate-500">
          Grafik çizimi için aynı parametreye ait en az 2 geçerli tarihli ölçüm gerekir.
        </p>
      </div>
    );
  }

  const values = activeSeries.points.map((p) => p.value);
  const firstVal = values[0];
  const lastVal = values[values.length - 1];
  const delta = Math.round((lastVal - firstVal) * 100) / 100;
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);

  let yMin = Math.floor(Math.max(0, minVal - (maxVal - minVal) * 0.25 - 1));
  let yMax = Math.ceil(maxVal + (maxVal - minVal) * 0.25 + 1);

  const hgbRefMin = patientGender === 'female' ? 12.0 : 13.5;
  const hgbRefMax = patientGender === 'female' ? 16.0 : 17.5;

  if (activeSeries.key === 'egfr') {
    yMin = Math.min(yMin, 15);
    yMax = Math.max(yMax, 60);
  } else if (activeSeries.key === 'hemoglobin') {
    yMin = Math.min(yMin, hgbRefMin - 2);
    yMax = Math.max(yMax, Math.ceil(hgbRefMax + 0.5));
  } else if (activeSeries.key === 'potassium') {
    yMin = Math.min(yMin, 2.5);
    yMax = Math.max(yMax, 6.0);
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-600" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Boylamasına Trend
            </h3>
            <span className="whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
              LOINC {activeSeries.loincCode}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-slate-600">
            {activeSeries.displayName}: {firstVal} → {lastVal} {activeSeries.unit}{' '}
            <span
              className={
                delta < 0 ? 'font-semibold text-rose-600' : 'font-semibold text-emerald-600'
              }
            >
              ({delta > 0 ? `+${delta}` : delta})
            </span>
          </p>
        </div>

        {/* Parameter Switcher */}
        {seriesList.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {seriesList.map((series) => {
              const isSelected = series.key === activeSeries.key;
              return (
                <button
                  key={series.key}
                  type="button"
                  onClick={() => setSelectedKey(series.key)}
                  className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {series.displayName}{' '}
                  <span className="font-mono text-[10px] opacity-75">({series.points.length})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Fixed-height container prevents Recharts SSR / zero-size warnings */}
      <div className="h-60 w-full">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={240}>
            <LineChart
              data={activeSeries.points}
              margin={{ top: 14, right: 20, left: 4, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="date"
                padding={{ left: 18, right: 18 }}
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={{ stroke: '#cbd5e1' }}
              />
              <YAxis
                domain={[yMin, yMax]}
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={{ stroke: '#cbd5e1' }}
                width={42}
              />
              <Tooltip content={<CustomTooltip />} />

              {activeSeries.key === 'egfr' && (
                <>
                  <ReferenceArea y1={yMin} y2={30} fill="#ffe4e6" fillOpacity={0.42} />
                  <ReferenceArea y1={30} y2={45} fill="#fef3c7" fillOpacity={0.38} />
                  <ReferenceLine
                    y={30}
                    stroke="#e11d48"
                    strokeDasharray="4 4"
                    label={{
                      value: '30 · R01',
                      position: 'insideTopLeft',
                      fill: '#be123c',
                      fontSize: 10,
                    }}
                  />
                  <ReferenceLine
                    y={45}
                    stroke="#d97706"
                    strokeDasharray="4 4"
                    label={{
                      value: '45 · R03',
                      position: 'insideTopLeft',
                      fill: '#b45309',
                      fontSize: 10,
                    }}
                  />
                </>
              )}

              {activeSeries.key === 'hemoglobin' && (
                <>
                  <ReferenceArea y1={hgbRefMin} y2={hgbRefMax} fill="#ecfdf5" fillOpacity={0.5} />
                  <ReferenceLine
                    y={hgbRefMin}
                    stroke="#059669"
                    strokeDasharray="4 4"
                    label={{
                      value: `Alt Ref ${hgbRefMin.toFixed(1)}`,
                      position: 'insideBottomLeft',
                      fill: '#047857',
                      fontSize: 10,
                    }}
                  />
                </>
              )}

              {activeSeries.key === 'potassium' && (
                <>
                  <ReferenceLine
                    y={5.5}
                    stroke="#e11d48"
                    strokeDasharray="4 4"
                    label={{
                      value: '5.5 · R06',
                      position: 'insideTopLeft',
                      fill: '#be123c',
                      fontSize: 10,
                    }}
                  />
                  <ReferenceLine
                    y={3.0}
                    stroke="#e11d48"
                    strokeDasharray="4 4"
                    label={{
                      value: '3.0 · R06',
                      position: 'insideBottomLeft',
                      fill: '#be123c',
                      fontSize: 10,
                    }}
                  />
                </>
              )}

              <Line
                type="monotone"
                dataKey="value"
                stroke="#4f46e5"
                strokeWidth={2.5}
                dot={{ r: 5, fill: '#4f46e5', stroke: '#ffffff', strokeWidth: 2 }}
                activeDot={{ r: 7, fill: '#312e81', stroke: '#ffffff', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg bg-slate-50 font-mono text-xs text-slate-400">
            Grafik hazırlanıyor...
          </div>
        )}
      </div>
    </div>
  );
}
