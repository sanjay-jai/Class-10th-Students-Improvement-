import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  LogOut,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdminSessionData,
  StudentRecord,
} from '../types/portal';
import { normalizeCompare } from '../utils/normalize';
import {
  BarDatum,
  HorizontalBarChart,
  PassFailDonut,
  ScoreDistributionChart,
  StudentVsAvgChart,
} from './Charts';

interface AdminDashboardProps {
  session: AdminSessionData;
  isSyncing: boolean;
  onSync: () => void;
  onLogout: () => void;
}

type StatusFilter = 'ALL' | 'PASS' | 'FAIL';
type AdminTab = 'overview' | 'blocks' | 'schools' | 'students';
type SortField = 'name' | 'total' | 'pct' | 'status';

interface GroupAggregate {
  key: string;
  sublabel?: string;
  total: number;
  passed: number;
  failed: number;
  passPct: number;
  avgPct: number;
  topTotal: number;
  schoolCount?: number;
}

const SUBJECT_PALETTE = [
  {
    border: 'border-t-blue-600',
    bg: 'from-blue-50/70 to-white',
    text: 'text-blue-700',
    bar: 'from-blue-600 to-indigo-600',
  },
  {
    border: 'border-t-emerald-500',
    bg: 'from-emerald-50/70 to-white',
    text: 'text-emerald-700',
    bar: 'from-emerald-500 to-teal-600',
  },
  {
    border: 'border-t-amber-500',
    bg: 'from-amber-50/70 to-white',
    text: 'text-amber-700',
    bar: 'from-amber-500 to-orange-500',
  },
  {
    border: 'border-t-violet-500',
    bg: 'from-violet-50/70 to-white',
    text: 'text-violet-700',
    bar: 'from-violet-500 to-purple-600',
  },
  {
    border: 'border-t-cyan-500',
    bg: 'from-cyan-50/70 to-white',
    text: 'text-cyan-700',
    bar: 'from-cyan-500 to-sky-600',
  },
];

function aggregateByGroup(
  items: StudentRecord[],
  keyFn: (s: StudentRecord) => string,
  sublabelFn?: (s: StudentRecord) => string
): GroupAggregate[] {
  const map = new Map<
    string,
    {
      key: string;
      sublabel?: string;
      students: StudentRecord[];
      schools: Set<string>;
    }
  >();

  for (const st of items) {
    const k = keyFn(st) || 'Unassigned';
    const norm = normalizeCompare(k);
    if (!map.has(norm)) {
      map.set(norm, {
        key: k,
        sublabel: sublabelFn?.(st),
        students: [],
        schools: new Set(),
      });
    }
    const bucket = map.get(norm)!;
    bucket.students.push(st);
    bucket.schools.add(normalizeCompare(st.schoolName));
  }

  return Array.from(map.values())
    .map((b) => {
      const total = b.students.length;
      const passed = b.students.filter((s) => s.computedResult === 'PASS').length;
      const failed = total - passed;
      const passPct = total > 0 ? Math.round((passed / total) * 1000) / 10 : 0;
      const avgPct =
        total > 0
          ? Math.round(
              (b.students.reduce((acc, s) => acc + s.percentage, 0) / total) * 10
            ) / 10
          : 0;
      const topTotal =
        total > 0 ? Math.max(...b.students.map((s) => s.totalMarks)) : 0;
      return {
        key: b.key,
        sublabel: b.sublabel,
        total,
        passed,
        failed,
        passPct,
        avgPct,
        topTotal,
        schoolCount: b.schools.size,
      };
    })
    .sort((a, b) => b.passPct - a.passPct);
}

function downloadCsv(students: StudentRecord[], filename: string) {
  const subjectNames = Array.from(
    new Set(students.flatMap((s) => s.subjects.map((sub) => sub.subject)))
  );
  const headers = [
    'EMIS / Roll ID',
    'Name',
    'School',
    'Block',
    ...subjectNames,
    'Total',
    'Max Total',
    'Percentage',
    'Result',
  ];

  const escapeCsv = (val: string | number) => {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const rows = students.map((s) => {
    const subjMap = new Map(s.subjects.map((sub) => [sub.subject, sub.mark ?? '']));
    return [
      s.rollNumber,
      s.name,
      s.schoolName,
      s.blockName,
      ...subjectNames.map((n) => subjMap.get(n) ?? ''),
      s.totalMarks,
      s.maxTotalMarks,
      `${s.percentage}%`,
      s.computedResult,
    ]
      .map(escapeCsv)
      .join(',');
  });

  const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AdminDashboard({
  session,
  isSyncing,
  onSync,
  onLogout,
}: AdminDashboardProps) {
  const { account, students: scopedStudents, schools: scopedSchools } = session;
  const isCollectorCeo = account.role === 'collector_ceo';
  const isBlock = account.role === 'block';
  const isSchool = account.role === 'school';

  const [activeTab, setActiveTab] = useState<AdminTab>(
    isSchool ? 'students' : 'overview'
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedBlock, setSelectedBlock] = useState<string>('ALL');
  const [selectedSchool, setSelectedSchool] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('total');
  const [sortDesc, setSortDesc] = useState(true);
  const [inspectedStudent, setInspectedStudent] = useState<StudentRecord | null>(
    null
  );

  // Interactive drill-down subset (Collector/CEO & Block views)
  const workingStudents = useMemo(() => {
    return scopedStudents.filter((s) => {
      if (
        isCollectorCeo &&
        selectedBlock !== 'ALL' &&
        normalizeCompare(s.blockName) !== normalizeCompare(selectedBlock)
      ) {
        return false;
      }
      if (
        !isSchool &&
        selectedSchool !== 'ALL' &&
        normalizeCompare(s.schoolName) !== normalizeCompare(selectedSchool)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedStudents, selectedBlock, selectedSchool, isCollectorCeo, isSchool]);

  const metrics = useMemo(() => {
    const total = workingStudents.length;
    const passed = workingStudents.filter(
      (s) => s.computedResult === 'PASS'
    ).length;
    const failed = total - passed;
    const passPct = total > 0 ? Math.round((passed / total) * 1000) / 10 : 0;
    const avgPct =
      total > 0
        ? Math.round(
            (workingStudents.reduce((acc, s) => acc + s.percentage, 0) / total) *
              10
          ) / 10
        : 0;
    const topScore =
      total > 0 ? Math.max(...workingStudents.map((s) => s.totalMarks)) : 0;
    const topStudent =
      total > 0
        ? workingStudents.reduce((best, s) =>
            s.totalMarks > best.totalMarks ? s : best
          )
        : null;
    const belowThreshold = workingStudents.filter(
      (s) => s.percentage < 35
    ).length;
    const schoolCount = new Set(
      workingStudents.map((s) => normalizeCompare(s.schoolName))
    ).size;
    const blockCount = new Set(
      workingStudents.map((s) => normalizeCompare(s.blockName))
    ).size;

    return {
      total,
      passed,
      failed,
      passPct,
      avgPct,
      topScore,
      topStudent,
      belowThreshold,
      schoolCount,
      blockCount,
    };
  }, [workingStudents]);

  const blockAggregates = useMemo(() => {
    if (!isCollectorCeo) return [];
    return aggregateByGroup(scopedStudents, (s) => s.blockName);
  }, [scopedStudents, isCollectorCeo]);

  const schoolAggregates = useMemo(() => {
    const base =
      isCollectorCeo && selectedBlock !== 'ALL'
        ? scopedStudents.filter(
            (s) => normalizeCompare(s.blockName) === normalizeCompare(selectedBlock)
          )
        : scopedStudents;
    return aggregateByGroup(
      base,
      (s) => s.schoolName,
      (s) => s.blockName
    );
  }, [scopedStudents, selectedBlock, isCollectorCeo]);

  const subjectAnalytics = useMemo(() => {
    const map = new Map<
      string,
      {
        subject: string;
        marks: number[];
        maxMark: number;
        passed: number;
        failed: number;
      }
    >();

    for (const st of workingStudents) {
      for (const sub of st.subjects) {
        if (!map.has(sub.subject)) {
          map.set(sub.subject, {
            subject: sub.subject,
            marks: [],
            maxMark: sub.maxMark,
            passed: 0,
            failed: 0,
          });
        }
        const entry = map.get(sub.subject)!;
        if (sub.mark !== null) entry.marks.push(sub.mark);
        if (sub.passed) entry.passed += 1;
        else entry.failed += 1;
      }
    }

    return Array.from(map.values()).map((entry) => {
      const count = entry.passed + entry.failed;
      const avg =
        entry.marks.length > 0
          ? Math.round(
              (entry.marks.reduce((a, b) => a + b, 0) / entry.marks.length) * 10
            ) / 10
          : 0;
      const highest = entry.marks.length > 0 ? Math.max(...entry.marks) : 0;
      const passPct = count > 0 ? Math.round((entry.passed / count) * 1000) / 10 : 0;
      return {
        subject: entry.subject,
        avg,
        highest,
        maxMark: entry.maxMark,
        passed: entry.passed,
        failed: entry.failed,
        passPct,
      };
    });
  }, [workingStudents]);

  const topSubject = useMemo(() => {
    if (subjectAnalytics.length === 0) return null;
    return [...subjectAnalytics].sort((a, b) => b.passPct - a.passPct)[0];
  }, [subjectAnalytics]);

  const scoreBands = useMemo(() => {
    const bands = [
      { band: '0-34%', min: 0, max: 34.999, passCount: 0, failCount: 0 },
      { band: '35-49%', min: 35, max: 49.999, passCount: 0, failCount: 0 },
      { band: '50-59%', min: 50, max: 59.999, passCount: 0, failCount: 0 },
      { band: '60-74%', min: 60, max: 74.999, passCount: 0, failCount: 0 },
      { band: '75-89%', min: 75, max: 89.999, passCount: 0, failCount: 0 },
      { band: '90-100%', min: 90, max: 1000, passCount: 0, failCount: 0 },
    ];
    for (const s of workingStudents) {
      const target = bands.find((b) => s.percentage >= b.min && s.percentage <= b.max);
      if (target) {
        if (s.computedResult === 'PASS') target.passCount += 1;
        else target.failCount += 1;
      }
    }
    return bands;
  }, [workingStudents]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = workingStudents.filter((s) => {
      if (statusFilter !== 'ALL' && s.computedResult !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        s.userId.toLowerCase().includes(q) ||
        s.schoolName.toLowerCase().includes(q) ||
        s.blockName.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortField === 'total') cmp = a.totalMarks - b.totalMarks;
      else if (sortField === 'pct') cmp = a.percentage - b.percentage;
      else cmp = a.computedResult.localeCompare(b.computedResult);
      return sortDesc ? -cmp : cmp;
    });

    return list;
  }, [workingStudents, statusFilter, searchQuery, sortField, sortDesc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDesc((d) => !d);
    } else {
      setSortField(field);
      setSortDesc(field === 'total' || field === 'pct');
    }
  };

  const availableTabs: Array<{ id: AdminTab; label: string }> = isCollectorCeo
    ? [
        { id: 'overview', label: 'Overview' },
        { id: 'blocks', label: 'Blocks' },
        { id: 'schools', label: 'Schools' },
        { id: 'students', label: 'Students' },
      ]
    : isBlock
    ? [
        { id: 'overview', label: 'Overview' },
        { id: 'schools', label: 'Schools' },
        { id: 'students', label: 'Students' },
      ]
    : [
        { id: 'students', label: 'Students' },
        { id: 'overview', label: 'Analytics' },
      ];

  const roleHeading = isCollectorCeo
    ? `${account.displayName} Dashboard`
    : isBlock
    ? `${account.blockScope || account.displayName} Block`
    : account.schoolScope || account.displayName;

  const roleSubtitle = isCollectorCeo
    ? 'District-wide inch-by-inch analytics'
    : isBlock
    ? 'Block-wise school & student results'
    : 'School student results';

  const blockBarItems: BarDatum[] = blockAggregates.map((b) => ({
    label: b.key,
    sublabel: `${b.schoolCount ?? 0} schools · ${b.total} students`,
    value: b.passPct,
    passCount: b.passed,
    failCount: b.failed,
    accent:
      b.passPct >= 75
        ? 'emerald'
        : b.passPct >= 55
        ? 'teal'
        : b.passPct >= 40
        ? 'amber'
        : 'red',
  }));

  const schoolBarItems: BarDatum[] = schoolAggregates.map((s) => ({
    label: s.key,
    sublabel: isCollectorCeo ? s.sublabel : `${s.total} students`,
    value: s.passPct,
    passCount: s.passed,
    failCount: s.failed,
    accent:
      s.passPct >= 75
        ? 'emerald'
        : s.passPct >= 55
        ? 'blue'
        : s.passPct >= 40
        ? 'amber'
        : 'red',
  }));

  const subjectBarItems: BarDatum[] = subjectAnalytics.map((sub, i) => ({
    label: sub.subject,
    sublabel: `Avg ${sub.avg}/${sub.maxMark} · High ${sub.highest}`,
    value: sub.passPct,
    passCount: sub.passed,
    failCount: sub.failed,
    accent: (['blue', 'emerald', 'amber', 'violet', 'teal'] as const)[i % 5],
  }));

  const activeSchoolDetails =
    isSchool && scopedSchools.length > 0 ? scopedSchools[0] : null;

  const subjectHeaders = useMemo(() => {
    return Array.from(
      new Set(workingStudents.flatMap((s) => s.subjects.map((sub) => sub.subject)))
    );
  }, [workingStudents]);

  const leadingGroup = isCollectorCeo
    ? blockAggregates[0]
    : schoolAggregates[0];

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#edf4fc] via-[#f4f7fc] to-[#eef7f4] flex flex-col">
      {/* Rainbow Top Civic Ribbon + Sticky Header */}
      <div
        className="h-1.5 w-full sticky top-0 z-30"
        style={{
          background:
            'linear-gradient(90deg, #f59e0b 0%, #2563eb 35%, #10b981 70%, #7c3aed 100%)',
        }}
      />
      <header className="w-full border-b border-slate-200/90 bg-white/95 sticky top-1.5 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <div className="w-9 h-9 rounded-full bg-white ring-2 ring-amber-400/60 p-0.5 flex items-center justify-center shadow-xs">
              <img
                src="/assets/aistudio/Tamilnadu-Government-Color_bd6d735c.png"
                alt="Tamil Nadu Government Emblem"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <span className="text-sm sm:text-base font-bold tracking-tight text-[#102848] block leading-tight">
                தொடர்ந்து படி தூத்துக்குடி
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-700 mt-0.5 block">
                {isCollectorCeo
                  ? 'District Command'
                  : isBlock
                  ? 'Block Analytics'
                  : 'School Console'}
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-2">
            {availableTabs.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#1b3b6f] to-[#2563eb] text-white shadow-sm shadow-blue-700/20'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSync}
              disabled={isSyncing}
              className="px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>Sync</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-7 space-y-6">
        {/* Executive Gradient Hero Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#162f5c] via-[#224a8c] to-[#0f766e] p-6 sm:p-7 text-white shadow-[0_20px_50px_-18px_rgba(27,59,111,0.45)]">
          <svg
            aria-hidden="true"
            viewBox="0 0 800 220"
            className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
            preserveAspectRatio="none"
          >
            <circle cx="720" cy="40" r="110" fill="none" stroke="#fbbf24" strokeWidth="2" />
            <circle cx="650" cy="180" r="75" fill="none" stroke="#6ee7b7" strokeWidth="1.5" />
            <path d="M0 190 Q 260 110 560 185 T 800 130" fill="none" stroke="#93c5fd" strokeWidth="2" />
          </svg>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200 font-medium mb-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>{roleSubtitle}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-sky-100">{account.userId}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {roleHeading}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex md:hidden items-center gap-1 p-1 bg-white/15 rounded-lg">
                {availableTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap ${
                      activeTab === t.id
                        ? 'bg-white text-[#1b3b6f] shadow-sm'
                        : 'text-white/85'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {isCollectorCeo && (
                <select
                  aria-label="Filter by block"
                  value={selectedBlock}
                  onChange={(e) => {
                    setSelectedBlock(e.target.value);
                    setSelectedSchool('ALL');
                  }}
                  className="h-9 px-3 text-xs font-semibold bg-white text-slate-900 border border-white/80 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
                >
                  <option value="ALL">All Blocks ({blockAggregates.length})</option>
                  {blockAggregates.map((b) => (
                    <option key={b.key} value={b.key}>
                      {b.key}
                    </option>
                  ))}
                </select>
              )}

              {!isSchool && (
                <select
                  aria-label="Filter by school"
                  value={selectedSchool}
                  onChange={(e) => setSelectedSchool(e.target.value)}
                  className="h-9 px-3 text-xs font-semibold bg-white text-slate-900 border border-white/80 rounded-lg max-w-[220px] shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
                >
                  <option value="ALL">All Schools ({schoolAggregates.length})</option>
                  {schoolAggregates.map((sc) => (
                    <option key={sc.key} value={sc.key}>
                      {sc.key}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    filteredStudents,
                    `${roleHeading.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-results.csv`
                  )
                }
                className="h-9 px-4 text-xs font-bold text-[#102848] bg-gradient-to-r from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 rounded-lg shadow-md transition-all inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>
        </section>

        {/* School Metadata Strip */}
        {isSchool &&
          activeSchoolDetails &&
          Object.keys(activeSchoolDetails.metadata).length > 0 && (
            <section className="bg-white border border-teal-200/80 border-l-4 border-l-teal-600 rounded-xl p-5 shadow-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {Object.entries(activeSchoolDetails.metadata)
                  .slice(0, 6)
                  .map(([k, v]) => (
                    <div key={k}>
                      <div className="text-[11px] font-medium text-teal-700 truncate">
                        {k}
                      </div>
                      <div className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                        {v}
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          )}

        {/* 6 Vibrant Color-Coded KPI Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="bg-gradient-to-br from-white to-indigo-50/70 border border-indigo-200/80 border-t-4 border-t-indigo-600 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-900/70">
                Students
              </span>
              <span className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-indigo-950 mt-2">
              {metrics.total}
            </div>
          </div>

          <div className="bg-gradient-to-br from-white to-emerald-50/75 border border-emerald-200/80 border-t-4 border-t-emerald-500 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-900/70">
                Passed
              </span>
              <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-2">
              {metrics.passed}
            </div>
          </div>

          <div className="bg-gradient-to-br from-white to-rose-50/75 border border-rose-200/80 border-t-4 border-t-rose-500 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-rose-900/70">
                Failed
              </span>
              <span className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                <XCircle className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-2">
              {metrics.failed}
            </div>
          </div>

          <div className="bg-gradient-to-br from-white to-teal-50/75 border border-teal-200/80 border-t-4 border-t-teal-500 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-teal-900/70">
                Pass Rate
              </span>
              <span className="w-7 h-7 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-teal-800 mt-2">
              {metrics.passPct}%
            </div>
            <div className="w-full h-1.5 bg-teal-100 rounded-full mt-2 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full"
                style={{ width: `${metrics.passPct}%` }}
              />
            </div>
          </div>

          <div className="bg-gradient-to-br from-white to-violet-50/75 border border-violet-200/80 border-t-4 border-t-violet-500 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-violet-900/70">
                Avg Score
              </span>
              <span className="w-7 h-7 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-violet-900 mt-2">
              {metrics.avgPct}%
            </div>
          </div>

          <div className="bg-gradient-to-br from-white to-amber-50/75 border border-amber-200/80 border-t-4 border-t-amber-500 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-900/70">
                {isCollectorCeo
                  ? 'Blocks / Schools'
                  : isBlock
                  ? 'Schools'
                  : 'Top Total'}
              </span>
              <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-800 mt-2">
              {isCollectorCeo
                ? `${metrics.blockCount} / ${metrics.schoolCount}`
                : isBlock
                ? metrics.schoolCount
                : metrics.topScore}
            </div>
          </div>
        </section>

        {/* OVERVIEW / ANALYTICS TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Innovative Spotlight Insights Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {metrics.topStudent && (
                <button
                  type="button"
                  onClick={() => setInspectedStudent(metrics.topStudent)}
                  className="text-left bg-gradient-to-br from-amber-50 via-white to-orange-50/60 border border-amber-200/90 rounded-xl p-4 hover:shadow-md transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-700">
                    <span>Top Scorer</span>
                    <Award className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-1.5 truncate group-hover:text-amber-800">
                    {metrics.topStudent.name}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {metrics.topStudent.schoolName}
                  </div>
                  <div className="mt-2 text-base font-bold font-mono tabular-nums text-amber-700">
                    {metrics.topStudent.totalMarks}/{metrics.topStudent.maxTotalMarks}{' '}
                    <span className="text-xs font-medium text-slate-500">
                      ({metrics.topStudent.percentage}%)
                    </span>
                  </div>
                </button>
              )}

              {leadingGroup && (
                <div className="bg-gradient-to-br from-emerald-50 via-white to-teal-50/60 border border-emerald-200/90 rounded-xl p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    <span>{isCollectorCeo ? 'Leading Block' : 'Leading School'}</span>
                    <Building2 className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-1.5 truncate">
                    {leadingGroup.key}
                  </div>
                  <div className="text-xs text-slate-500">
                    {leadingGroup.passed} Pass · {leadingGroup.failed} Fail
                  </div>
                  <div className="mt-2 text-base font-bold font-mono tabular-nums text-emerald-700">
                    {leadingGroup.passPct}% Pass Rate
                  </div>
                </div>
              )}

              {topSubject && (
                <div className="bg-gradient-to-br from-blue-50 via-white to-indigo-50/60 border border-blue-200/90 rounded-xl p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-blue-700">
                    <span>Strongest Subject</span>
                    <BookOpen className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-1.5 truncate">
                    {topSubject.subject}
                  </div>
                  <div className="text-xs text-slate-500">
                    Avg {topSubject.avg}/{topSubject.maxMark} · High {topSubject.highest}
                  </div>
                  <div className="mt-2 text-base font-bold font-mono tabular-nums text-blue-700">
                    {topSubject.passPct}% Pass
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setStatusFilter('FAIL');
                  setActiveTab('students');
                }}
                className="text-left bg-gradient-to-br from-rose-50 via-white to-pink-50/60 border border-rose-200/90 rounded-xl p-4 hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-rose-700">
                  <span>Attention Needed</span>
                  <XCircle className="w-4 h-4 text-rose-500" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1.5 group-hover:text-rose-800">
                  {metrics.failed} Failed Students
                </div>
                <div className="text-xs text-slate-500">
                  {metrics.belowThreshold} scored below 35%
                </div>
                <div className="mt-2 text-xs font-bold text-rose-700">
                  View Failed List →
                </div>
              </button>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center gap-2 mb-5">
                  <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" />
                  <h2 className="text-base font-bold text-slate-900">
                    Pass vs Fail
                  </h2>
                </div>
                <PassFailDonut passed={metrics.passed} failed={metrics.failed} />
              </section>

              <section className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Score Distribution
                  </h2>
                </div>
                <ScoreDistributionChart bands={scoreBands} />
              </section>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {isCollectorCeo && (
                <section className="lg:col-span-6 bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500" />
                      <h2 className="text-base font-bold text-slate-900">
                        Block Pass Rate
                      </h2>
                    </div>
                    {selectedBlock !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBlock('ALL');
                          setSelectedSchool('ALL');
                        }}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Reset Block
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto pr-1">
                    <HorizontalBarChart
                      items={blockBarItems}
                      showRanks
                      selectedLabel={selectedBlock === 'ALL' ? null : selectedBlock}
                      onSelect={(label) => {
                        setSelectedBlock((prev) =>
                          normalizeCompare(prev) === normalizeCompare(label)
                            ? 'ALL'
                            : label
                        );
                        setSelectedSchool('ALL');
                      }}
                    />
                  </div>
                </section>
              )}

              {!isSchool && (
                <section className="lg:col-span-6 bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-teal-500 to-cyan-500" />
                      <h2 className="text-base font-bold text-slate-900">
                        School Pass Rate
                      </h2>
                    </div>
                    {selectedSchool !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setSelectedSchool('ALL')}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Reset School
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto pr-1">
                    <HorizontalBarChart
                      items={schoolBarItems}
                      showRanks
                      selectedLabel={selectedSchool === 'ALL' ? null : selectedSchool}
                      onSelect={(label) =>
                        setSelectedSchool((prev) =>
                          normalizeCompare(prev) === normalizeCompare(label)
                            ? 'ALL'
                            : label
                        )
                      }
                    />
                  </div>
                </section>
              )}

              <section
                className={`${
                  isCollectorCeo ? 'lg:col-span-12' : 'lg:col-span-6'
                } bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs`}
              >
                <div className="flex items-center gap-2 mb-5">
                  <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-violet-500 to-purple-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Subject Pass Rate &amp; Averages
                  </h2>
                </div>

                {/* Color-Coded Subject Spectrum Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 mb-6">
                  {subjectAnalytics.map((sub, idx) => {
                    const theme = SUBJECT_PALETTE[idx % SUBJECT_PALETTE.length];
                    return (
                      <div
                        key={sub.subject}
                        className={`rounded-xl border border-slate-200/90 border-t-4 ${theme.border} bg-gradient-to-b ${theme.bg} p-4`}
                      >
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {sub.subject}
                        </div>
                        <div
                          className={`text-xl font-bold font-mono tabular-nums mt-1 ${theme.text}`}
                        >
                          {sub.passPct}%
                        </div>
                        <div className="w-full h-1.5 bg-slate-200/80 rounded-full my-2 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${theme.bar}`}
                            style={{ width: `${sub.passPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
                          <span>Avg {sub.avg}</span>
                          <span>High {sub.highest}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className={isCollectorCeo ? 'lg:col-span-6' : 'lg:col-span-12'}>
                    <HorizontalBarChart items={subjectBarItems} />
                  </div>
                  {isCollectorCeo && (
                    <div className="lg:col-span-6 overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                            <th className="py-2.5 px-3 font-semibold">Subject</th>
                            <th className="py-2.5 px-2 text-right font-semibold">
                              Pass
                            </th>
                            <th className="py-2.5 px-2 text-right font-semibold">
                              Fail
                            </th>
                            <th className="py-2.5 px-2 text-right font-semibold">
                              Avg
                            </th>
                            <th className="py-2.5 px-3 text-right font-semibold">
                              High
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {subjectAnalytics.map((s) => (
                            <tr key={s.subject} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-semibold text-slate-900">
                                {s.subject}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                                {s.passed}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-rose-700 font-semibold">
                                {s.failed}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800">
                                {s.avg}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-indigo-700 font-semibold">
                                {s.highest}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* BLOCKS TAB */}
        {activeTab === 'blocks' && isCollectorCeo && (
          <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 bg-gradient-to-r from-indigo-50/70 via-white to-amber-50/60 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Block-Wise Summary
              </h2>
              <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-200 font-mono tabular-nums">
                {blockAggregates.length} Blocks
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-600">
                    <th className="py-3 px-6 font-semibold">Block</th>
                    <th className="py-3 px-4 font-semibold text-right">Schools</th>
                    <th className="py-3 px-4 font-semibold text-right">Students</th>
                    <th className="py-3 px-4 font-semibold text-right">Pass</th>
                    <th className="py-3 px-4 font-semibold text-right">Fail</th>
                    <th className="py-3 px-4 font-semibold text-right">Pass %</th>
                    <th className="py-3 px-4 font-semibold text-right">Avg %</th>
                    <th className="py-3 px-6 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {blockAggregates.map((b) => (
                    <tr key={b.key} className="hover:bg-indigo-50/30 transition-colors">
                      <td className="py-3 px-6 font-semibold text-slate-900">
                        {b.key}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {b.schoolCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {b.total}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        {b.passed}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700 font-semibold">
                        {b.failed}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div className="inline-flex items-center gap-2 justify-end">
                          <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                            <div
                              className={`h-full rounded-full ${
                                b.passPct >= 75
                                  ? 'bg-emerald-500'
                                  : b.passPct >= 50
                                  ? 'bg-blue-600'
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${b.passPct}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-900">
                            {b.passPct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {b.avgPct}%
                      </td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBlock(b.key);
                            setSelectedSchool('ALL');
                            setActiveTab('schools');
                          }}
                          className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md hover:bg-indigo-100 cursor-pointer"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* SCHOOLS TAB */}
        {activeTab === 'schools' && !isSchool && (
          <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 bg-gradient-to-r from-teal-50/70 via-white to-blue-50/60 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                School-Wise Summary
              </h2>
              <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-md border border-teal-200 font-mono tabular-nums">
                {schoolAggregates.length} Schools
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-600">
                    <th className="py-3 px-6 font-semibold">School</th>
                    <th className="py-3 px-4 font-semibold">Block</th>
                    <th className="py-3 px-4 font-semibold text-right">Students</th>
                    <th className="py-3 px-4 font-semibold text-right">Pass</th>
                    <th className="py-3 px-4 font-semibold text-right">Fail</th>
                    <th className="py-3 px-4 font-semibold text-right">Pass %</th>
                    <th className="py-3 px-4 font-semibold text-right">Avg %</th>
                    <th className="py-3 px-6 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schoolAggregates.map((sc) => (
                    <tr key={sc.key} className="hover:bg-teal-50/30 transition-colors">
                      <td className="py-3 px-6 font-semibold text-slate-900">
                        {sc.key}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {sc.sublabel || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {sc.total}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        {sc.passed}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700 font-semibold">
                        {sc.failed}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div className="inline-flex items-center gap-2 justify-end">
                          <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                            <div
                              className={`h-full rounded-full ${
                                sc.passPct >= 75
                                  ? 'bg-emerald-500'
                                  : sc.passPct >= 50
                                  ? 'bg-blue-600'
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${sc.passPct}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-900">
                            {sc.passPct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {sc.avgPct}%
                      </td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSchool(sc.key);
                            setActiveTab('students');
                          }}
                          className="text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-md hover:bg-teal-100 cursor-pointer"
                        >
                          Students
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* STUDENTS TAB */}
        {activeTab === 'students' && (
          <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 bg-gradient-to-r from-blue-50/70 via-white to-emerald-50/60 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student or EMIS ID..."
                    className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-blue-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/70">
                  {(['ALL', 'PASS', 'FAIL'] as StatusFilter[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                        statusFilter === st
                          ? st === 'PASS'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : st === 'FAIL'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'bg-[#1b3b6f] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st === 'ALL' ? 'All' : st === 'PASS' ? 'Pass' : 'Fail'}
                    </button>
                  ))}
                </div>
              </div>

              <span className="text-xs font-semibold text-blue-800 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200 font-mono tabular-nums">
                {filteredStudents.length} Students
              </span>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="py-14 text-center text-xs text-slate-500">
                No matching students found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-600">
                      <th className="py-3 px-5 font-semibold">EMIS ID</th>
                      <th className="py-3 px-4 font-semibold">
                        <button
                          type="button"
                          onClick={() => toggleSort('name')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          <span>Student</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      {!isSchool && (
                        <th className="py-3 px-4 font-semibold">School</th>
                      )}
                      {isCollectorCeo && (
                        <th className="py-3 px-4 font-semibold">Block</th>
                      )}
                      {subjectHeaders.map((sub) => (
                        <th
                          key={sub}
                          className="py-3 px-3 font-semibold text-right whitespace-nowrap"
                        >
                          {sub}
                        </th>
                      ))}
                      <th className="py-3 px-4 font-semibold text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('total')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          <span>Total</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-4 font-semibold text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('pct')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          <span>%</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-5 font-semibold text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('status')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          <span>Result</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.map((st) => {
                      const pass = st.computedResult === 'PASS';
                      const subjMap = new Map(
                        st.subjects.map((sub) => [sub.subject, sub])
                      );
                      return (
                        <tr
                          key={`${st.id}-${st.rowIndex}`}
                          onClick={() => setInspectedStudent(st)}
                          className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                            {st.rollNumber}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                            {st.name}
                          </td>
                          {!isSchool && (
                            <td className="py-2.5 px-4 text-xs text-slate-600 max-w-[180px] truncate">
                              {st.schoolName}
                            </td>
                          )}
                          {isCollectorCeo && (
                            <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                              {st.blockName}
                            </td>
                          )}
                          {subjectHeaders.map((subName) => {
                            const entry = subjMap.get(subName);
                            return (
                              <td
                                key={subName}
                                className={`py-2.5 px-3 text-right font-mono tabular-nums text-xs ${
                                  entry && !entry.passed
                                    ? 'text-rose-700 font-bold bg-rose-50/50'
                                    : 'text-slate-800'
                                }`}
                              >
                                {entry ? entry.rawValue : '—'}
                              </td>
                            );
                          })}
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-indigo-950 whitespace-nowrap">
                            {st.totalMarks}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {st.percentage}%
                          </td>
                          <td className="py-2.5 px-5 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold ${
                                pass
                                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                                  : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                              }`}
                            >
                              {pass ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5" />
                              )}
                              <span>{st.computedResult}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Inch-by-Inch Student Deep-Dive Drawer */}
      {inspectedStudent && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/35 flex justify-end"
          onClick={() => setInspectedStudent(null)}
        >
          <aside
            className="w-full max-w-lg bg-white h-full border-l border-slate-200 overflow-y-auto flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#162f5c] via-[#214685] to-[#0f766e] p-6 text-white flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-amber-200 font-mono">
                  {inspectedStudent.rollNumber} · {inspectedStudent.schoolName}
                </div>
                <h2 className="text-xl font-bold text-white mt-1">
                  {inspectedStudent.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectedStudent(null)}
                aria-label="Close drawer"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="grid grid-cols-3 gap-3">
                <div
                  className={`rounded-xl p-3.5 border ${
                    inspectedStudent.computedResult === 'PASS'
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-rose-50 border-rose-200'
                  }`}
                >
                  <div className="text-xs text-slate-600">Result</div>
                  <div
                    className={`text-sm font-bold mt-1 inline-flex items-center gap-1 ${
                      inspectedStudent.computedResult === 'PASS'
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {inspectedStudent.computedResult === 'PASS' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    <span>{inspectedStudent.computedResult}</span>
                  </div>
                </div>
                <div className="rounded-xl p-3.5 bg-indigo-50 border border-indigo-200">
                  <div className="text-xs text-indigo-800">Total</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-indigo-950 mt-1">
                    {inspectedStudent.totalMarks}/
                    {inspectedStudent.maxTotalMarks}
                  </div>
                </div>
                <div className="rounded-xl p-3.5 bg-amber-50 border border-amber-200">
                  <div className="text-xs text-amber-800">Percentage</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-amber-950 mt-1">
                    {inspectedStudent.percentage}%
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Subject Marks vs Scope Average
                </h3>
                <StudentVsAvgChart
                  subjects={inspectedStudent.subjects.map((sub) => {
                    const peers = workingStudents
                      .map(
                        (w) =>
                          w.subjects.find((ws) => ws.subject === sub.subject)
                            ?.mark
                      )
                      .filter((m): m is number => m !== null && m !== undefined);
                    const avg =
                      peers.length > 0
                        ? Math.round(
                            (peers.reduce((a, b) => a + b, 0) / peers.length) *
                              10
                          ) / 10
                        : 0;
                    return {
                      subject: sub.subject,
                      studentMark: sub.mark ?? 0,
                      avgMark: avg,
                      maxMark: sub.maxMark,
                      passed: sub.passed,
                    };
                  })}
                />
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Sheet Record Details
                </h3>
                <dl className="grid grid-cols-2 gap-3 text-xs">
                  {Object.entries(inspectedStudent.details)
                    .filter(
                      ([k]) =>
                        !/^(user\s*id|userid|password|pass|pwd)$/i.test(k.trim())
                    )
                    .map(([k, v]) => (
                      <div key={k} className="border-t border-slate-100 pt-2">
                        <dt className="text-slate-500 truncate">{k}</dt>
                        <dd className="text-slate-900 font-semibold mt-0.5 break-words">
                          {v}
                        </dd>
                      </div>
                    ))}
                </dl>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
