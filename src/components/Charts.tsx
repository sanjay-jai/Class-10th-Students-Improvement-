import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';

interface PassFailDonutProps {
  passed: number;
  failed: number;
  size?: number;
}

export function PassFailDonut({ passed, failed, size = 176 }: PassFailDonutProps) {
  const total = passed + failed;
  const passPct = total > 0 ? Math.round((passed / total) * 1000) / 10 : 0;
  const failPct = total > 0 ? Math.round((failed / total) * 1000) / 10 : 0;

  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const passArc = total > 0 ? (passed / total) * circumference : 0;
  const failArc = total > 0 ? (failed / total) * circumference : 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 drop-shadow-sm"
        >
          <defs>
            <linearGradient id="donutPassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#0d9488" />
            </linearGradient>
            <linearGradient id="donutFailGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
          />
          {failed > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="url(#donutFailGrad)"
              strokeWidth={strokeWidth}
              strokeDasharray={`${failArc} ${circumference}`}
              strokeDashoffset={-passArc}
            />
          )}
          {passed > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="url(#donutPassGrad)"
              strokeWidth={strokeWidth}
              strokeDasharray={`${passArc} ${circumference}`}
              strokeDashoffset={0}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold font-mono tabular-nums text-[#102848]">
            {passPct}%
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Pass Rate
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50/70 border border-emerald-200/80">
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-950">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Passed</span>
          </div>
          <div className="text-sm font-mono tabular-nums text-emerald-800 font-bold">
            {passed}{' '}
            <span className="text-xs text-emerald-600 font-normal">
              ({passPct}%)
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-rose-50 to-orange-50/60 border border-rose-200/80">
          <div className="flex items-center gap-2 text-sm font-medium text-rose-950">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Failed</span>
          </div>
          <div className="text-sm font-mono tabular-nums text-rose-800 font-bold">
            {failed}{' '}
            <span className="text-xs text-rose-600 font-normal">
              ({failPct}%)
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80">
          <span className="text-xs font-medium text-slate-500">
            Total Appeared
          </span>
          <span className="text-sm font-mono tabular-nums text-slate-900 font-bold">
            {total}
          </span>
        </div>
      </div>
    </div>
  );
}

export interface BarDatum {
  label: string;
  sublabel?: string;
  value: number;
  maxValue?: number;
  passCount?: number;
  failCount?: number;
  accent?: 'blue' | 'emerald' | 'amber' | 'red' | 'violet' | 'teal';
}

interface HorizontalBarChartProps {
  items: BarDatum[];
  unit?: string;
  onSelect?: (label: string) => void;
  selectedLabel?: string | null;
  emptyText?: string;
  showRanks?: boolean;
}

export function HorizontalBarChart({
  items,
  unit = '%',
  onSelect,
  selectedLabel,
  emptyText = 'No records',
  showRanks = false,
}: HorizontalBarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (items.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-500">{emptyText}</div>
    );
  }

  return (
    <div className="space-y-2.5">
      {items.map((item, idx) => {
        const max = item.maxValue ?? 100;
        const widthPct = Math.max(0, Math.min(100, (item.value / max) * 100));
        const isSelected = selectedLabel === item.label;
        const isHovered = hoveredIdx === idx;
        const barGradient =
          item.accent === 'emerald'
            ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
            : item.accent === 'amber'
            ? 'bg-gradient-to-r from-amber-400 to-orange-500'
            : item.accent === 'red'
            ? 'bg-gradient-to-r from-rose-500 to-red-600'
            : item.accent === 'violet'
            ? 'bg-gradient-to-r from-violet-500 to-indigo-600'
            : item.accent === 'teal'
            ? 'bg-gradient-to-r from-teal-500 to-cyan-600'
            : 'bg-gradient-to-r from-blue-600 to-indigo-600';

        const rankBadgeClass =
          idx === 0
            ? 'bg-amber-100 text-amber-800 border-amber-300'
            : idx === 1
            ? 'bg-sky-100 text-sky-800 border-sky-300'
            : idx === 2
            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
            : 'bg-slate-100 text-slate-600 border-slate-200';

        return (
          <button
            key={item.label}
            type="button"
            onClick={() => onSelect?.(item.label)}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            disabled={!onSelect}
            className={`w-full text-left group rounded-xl px-3 py-2.5 transition-all border ${
              onSelect
                ? 'cursor-pointer hover:bg-blue-50/40 hover:border-blue-200/80'
                : 'cursor-default border-transparent'
            } ${
              isSelected
                ? 'bg-blue-50/80 border-blue-300 ring-1 ring-blue-200'
                : 'border-slate-100 bg-slate-50/40'
            }`}
          >
            <div className="flex items-center justify-between gap-3 mb-1.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {showRanks && (
                  <span
                    className={`w-6 h-6 rounded-md border text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0 ${rankBadgeClass}`}
                  >
                    {idx + 1}
                  </span>
                )}
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-slate-900 truncate block">
                    {item.label}
                  </span>
                  {item.sublabel && (
                    <span className="text-[11px] text-slate-500 truncate block">
                      {item.sublabel}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-xs">
                {typeof item.passCount === 'number' &&
                  typeof item.failCount === 'number' && (
                    <span className="text-[11px]">
                      <span className="text-emerald-700 font-semibold">
                        {item.passCount}P
                      </span>{' '}
                      /{' '}
                      <span className="text-rose-600 font-semibold">
                        {item.failCount}F
                      </span>
                    </span>
                  )}
                <span className="font-bold text-slate-900 bg-white px-2 py-0.5 rounded-md border border-slate-200/80">
                  {item.value}
                  {unit}
                </span>
              </div>
            </div>
            <div className="w-full h-2.5 bg-slate-200/70 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barGradient} ${
                  isHovered ? 'brightness-110' : ''
                }`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

interface ScoreBandDatum {
  band: string;
  passCount: number;
  failCount: number;
}

export function ScoreDistributionChart({ bands }: { bands: ScoreBandDatum[] }) {
  const maxCount = Math.max(
    1,
    ...bands.map((b) => b.passCount + b.failCount)
  );
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  return (
    <div className="pt-2">
      <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-48 pb-2 border-b border-slate-200">
        {bands.map((b, idx) => {
          const total = b.passCount + b.failCount;
          const totalHeightPct = Math.round((total / maxCount) * 100);
          const passRatio = total > 0 ? (b.passCount / total) * 100 : 0;
          const failRatio = total > 0 ? (b.failCount / total) * 100 : 0;
          const active = activeIdx === idx;

          return (
            <div
              key={b.band}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              className="h-full flex flex-col items-center justify-end gap-1.5 cursor-default"
            >
              <span
                className={`text-[11px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-700 bg-slate-100/80'
                }`}
              >
                {total}
              </span>
              <div
                className={`w-full max-w-[44px] rounded-t-lg overflow-hidden bg-slate-100 flex flex-col justify-end transition-all duration-200 ${
                  active ? 'ring-2 ring-indigo-300 scale-[1.03]' : ''
                }`}
                style={{
                  height: `${Math.max(total > 0 ? 10 : 3, totalHeightPct)}%`,
                }}
                title={`${b.band}: ${b.passCount} Pass, ${b.failCount} Fail`}
              >
                {b.failCount > 0 && (
                  <div
                    className="w-full bg-gradient-to-b from-rose-400 to-red-600"
                    style={{ height: `${failRatio}%` }}
                  />
                )}
                {b.passCount > 0 && (
                  <div
                    className="w-full bg-gradient-to-b from-emerald-400 to-teal-600"
                    style={{ height: `${passRatio}%` }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-6 gap-2 sm:gap-3 pt-2.5 text-center">
        {bands.map((b) => (
          <span
            key={b.band}
            className="text-[11px] font-mono tabular-nums font-medium text-slate-600"
          >
            {b.band}
          </span>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
        <span className="text-[11px] text-slate-500">
          {activeIdx !== null
            ? `${bands[activeIdx].band}: ${bands[activeIdx].passCount} Pass · ${bands[activeIdx].failCount} Fail`
            : 'Hover a score band for details'}
        </span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
            <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-r from-emerald-400 to-teal-600" />
            Pass
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-rose-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-r from-rose-400 to-red-600" />
            Fail
          </span>
        </div>
      </div>
    </div>
  );
}

interface RadialScoreGaugeProps {
  percentage: number;
  passed: boolean;
}

export function RadialScoreGauge({ percentage, passed }: RadialScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const size = 152;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 drop-shadow-sm"
      >
        <defs>
          <linearGradient id="radialGaugeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={passed ? '#10b981' : '#f43f5e'} />
            <stop offset="100%" stopColor={passed ? '#0284c7' : '#dc2626'} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#radialGaugeGrad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
          {clamped}%
        </span>
        <span
          className={`text-[11px] font-semibold ${
            passed ? 'text-emerald-700' : 'text-rose-600'
          }`}
        >
          Score
        </span>
      </div>
    </div>
  );
}

interface StudentVsAvgChartProps {
  subjects: Array<{
    subject: string;
    studentMark: number;
    avgMark: number;
    maxMark: number;
    passed: boolean;
  }>;
}

const SUBJECT_BAR_COLORS = [
  'from-blue-600 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-500',
  'from-violet-500 to-purple-600',
  'from-cyan-500 to-sky-600',
];

export function StudentVsAvgChart({ subjects }: StudentVsAvgChartProps) {
  if (subjects.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-500">
        No subject marks available
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {subjects.map((s, idx) => {
        const studentPct = Math.min(100, (s.studentMark / s.maxMark) * 100);
        const avgPct = Math.min(100, (s.avgMark / s.maxMark) * 100);
        const grad = s.passed
          ? SUBJECT_BAR_COLORS[idx % SUBJECT_BAR_COLORS.length]
          : 'from-rose-500 to-red-600';

        return (
          <div key={s.subject} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 truncate pr-2">
                {s.subject}
              </span>
              <span className="font-mono tabular-nums text-slate-600 shrink-0">
                <strong className="text-slate-900">{s.studentMark}</strong> /{' '}
                {s.maxMark}
                <span className="text-slate-400 mx-1.5">·</span>
                Avg {s.avgMark}
              </span>
            </div>
            <div className="relative h-3 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 bg-gradient-to-r ${grad}`}
                style={{ width: `${studentPct}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-900/80"
                style={{ left: `${avgPct}%` }}
                title={`Average: ${s.avgMark}`}
              />
            </div>
          </div>
        );
      })}
      <div className="pt-2 flex items-center gap-4 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2 rounded-sm bg-gradient-to-r from-blue-600 to-indigo-600" />
          Student Mark
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-0.5 h-3 bg-slate-900" />
          Peer Average
        </span>
      </div>
    </div>
  );
}
