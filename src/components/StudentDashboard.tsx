import { useMemo } from 'react';
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  GraduationCap,
  LogOut,
  MessageSquare,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { StudentSessionData } from '../types/portal';
import { RadialScoreGauge, StudentVsAvgChart } from './Charts';

interface StudentDashboardProps {
  session: StudentSessionData;
  onLogout: () => void;
}

const CHATBOT_BOX_THEMES = [
  {
    card: 'bg-gradient-to-br from-blue-50 via-white to-indigo-50/70 border-blue-200 hover:border-blue-400',
    num: 'bg-blue-600 text-white',
    icon: 'text-blue-600',
    title: 'text-blue-950 group-hover:text-blue-700',
  },
  {
    card: 'bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 border-emerald-200 hover:border-emerald-400',
    num: 'bg-emerald-600 text-white',
    icon: 'text-emerald-600',
    title: 'text-emerald-950 group-hover:text-emerald-700',
  },
  {
    card: 'bg-gradient-to-br from-amber-50 via-white to-orange-50/70 border-amber-200 hover:border-amber-400',
    num: 'bg-amber-500 text-white',
    icon: 'text-amber-600',
    title: 'text-amber-950 group-hover:text-amber-700',
  },
  {
    card: 'bg-gradient-to-br from-violet-50 via-white to-purple-50/70 border-violet-200 hover:border-violet-400',
    num: 'bg-violet-600 text-white',
    icon: 'text-violet-600',
    title: 'text-violet-950 group-hover:text-violet-700',
  },
  {
    card: 'bg-gradient-to-br from-cyan-50 via-white to-sky-50/70 border-cyan-200 hover:border-cyan-400',
    num: 'bg-cyan-600 text-white',
    icon: 'text-cyan-600',
    title: 'text-cyan-950 group-hover:text-cyan-700',
  },
];

export function StudentDashboard({
  session,
  onLogout,
}: StudentDashboardProps) {
  const { student, schoolRank, schoolSize, subjectAverages, chatbotLinks } =
    session;
  const isPassed = student.computedResult === 'PASS';

  const subjectComparisons = useMemo(() => {
    return student.subjects.map((subj) => ({
      subject: subj.subject,
      studentMark: subj.mark ?? 0,
      avgMark: subjectAverages[subj.subject] ?? 0,
      maxMark: subj.maxMark,
      passed: subj.passed,
    }));
  }, [student.subjects, subjectAverages]);

  const detailEntries = useMemo(() => {
    return Object.entries(student.details).filter(
      ([key]) => !/^(user\s*id|userid|password|pass|pwd)$/i.test(key.trim())
    );
  }, [student.details]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#edf4fc] via-[#f4f7fc] to-[#eef7f4] flex flex-col">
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
              <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-700 mt-0.5 block">
                Student Scorecard
              </span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-slate-600 whitespace-nowrap">
            <span className="font-medium text-slate-800">{student.schoolName}</span>
            <span aria-hidden="true">·</span>
            <span>{student.blockName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-blue-700 font-semibold">
              {student.userId}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 space-y-6">
        {/* Vibrant Student Identity & Result Hero Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#162f5c] via-[#224a8c] to-[#0f766e] p-6 sm:p-7 text-white shadow-[0_20px_50px_-18px_rgba(27,59,111,0.4)]">
          <svg
            aria-hidden="true"
            viewBox="0 0 800 220"
            className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
            preserveAspectRatio="none"
          >
            <circle cx="710" cy="40" r="95" fill="none" stroke="#fbbf24" strokeWidth="2" />
            <path d="M0 185 Q 250 100 540 175 T 800 120" fill="none" stroke="#6ee7b7" strokeWidth="2" />
          </svg>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200 font-medium">
                <GraduationCap className="w-4 h-4 text-amber-300" />
                <span className="font-mono">{student.rollNumber}</span>
                {student.className && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Class {student.className}
                      {student.section ? `-${student.section}` : ''}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="text-sky-100">{student.schoolName}</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-200">{student.blockName}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {student.name}
              </h1>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 lg:pt-0 border-t lg:border-t-0 border-white/15">
              <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3">
                <div className="text-[11px] text-sky-100 mb-1">Result</div>
                <div
                  className={`inline-flex items-center gap-1.5 text-base font-bold ${
                    isPassed ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {isPassed ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{student.computedResult}</span>
                </div>
              </div>

              <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3">
                <div className="text-[11px] text-sky-100 mb-1">Total</div>
                <div className="text-base font-bold font-mono tabular-nums text-white">
                  {student.totalMarks}
                  <span className="text-xs font-normal text-sky-200">
                    /{student.maxTotalMarks}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3">
                <div className="text-[11px] text-sky-100 mb-1">Percentage</div>
                <div className="text-base font-bold font-mono tabular-nums text-amber-300">
                  {student.percentage}%
                </div>
              </div>

              <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3">
                <div className="text-[11px] text-sky-100 mb-1">School Rank</div>
                <div className="text-base font-bold font-mono tabular-nums text-white inline-flex items-center gap-1">
                  <Award className="w-4 h-4 text-amber-300" />
                  <span>#{schoolRank}</span>
                  <span className="text-xs font-normal text-sky-200">
                    /{schoolSize}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Marks Table + Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-6 flex flex-col shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Subject Marks
                </h2>
              </div>
              <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md border border-blue-200 font-mono tabular-nums">
                {student.subjects.length} Subjects
              </span>
            </div>

            {student.subjects.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No subject columns detected.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-600">
                      <th className="py-2.5 px-3 font-semibold">Subject</th>
                      <th className="py-2.5 px-3 font-semibold text-right">
                        Mark
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right">
                        Max
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right">
                        School Avg
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {subjectComparisons.map((row) => (
                      <tr key={row.subject} className="hover:bg-blue-50/40">
                        <td className="py-3 px-3 font-semibold text-slate-900">
                          {row.subject}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-indigo-950">
                          {row.studentMark}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">
                          {row.maxMark}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">
                          {row.avgMark}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span
                            className={`inline-flex items-center justify-end gap-1 px-2 py-0.5 rounded-md text-xs font-bold ${
                              row.passed
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                                : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                            }`}
                          >
                            {row.passed ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            <span>{row.passed ? 'Pass' : 'Fail'}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-6 flex flex-col justify-between gap-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" />
                <h2 className="text-base font-bold text-slate-900">
                  Performance
                </h2>
              </div>
              <span className="text-xs font-medium text-teal-700">
                vs School Avg
              </span>
            </div>

            <div className="flex justify-center py-2">
              <RadialScoreGauge
                percentage={student.percentage}
                passed={isPassed}
              />
            </div>

            <StudentVsAvgChart subjects={subjectComparisons} />
          </section>
        </div>

        {/* Dedicated Colorful Chatbot Box with 5 Links as Boxes */}
        <section
          aria-labelledby="chatbot-box-heading"
          className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7 shadow-xs"
        >
          <div className="flex items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1b3b6f] to-[#0d9488] flex items-center justify-center text-white shadow-sm shrink-0">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="chatbot-box-heading"
                  className="text-lg font-bold text-slate-900 flex items-center gap-1.5"
                >
                  <span>Chatbot</span>
                  <Sparkles className="w-4 h-4 text-amber-500" />
                </h2>
              </div>
            </div>
            <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-200 font-mono tabular-nums">
              {chatbotLinks.length} Links
            </span>
          </div>

          {chatbotLinks.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No links found.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {chatbotLinks.map((link, index) => {
                const theme =
                  CHATBOT_BOX_THEMES[index % CHATBOT_BOX_THEMES.length];
                return (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`group border rounded-xl p-4 flex flex-col justify-between gap-4 transition-all hover:shadow-md min-h-[104px] ${theme.card}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`w-6 h-6 rounded-md text-[11px] font-bold font-mono tabular-nums flex items-center justify-center ${theme.num}`}
                      >
                        0{index + 1}
                      </span>
                      <ArrowUpRight
                        className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0 ${theme.icon}`}
                      />
                    </div>

                    <div
                      className={`text-sm font-bold line-clamp-2 ${theme.title}`}
                    >
                      {link.title}
                    </div>
                  </a>
                );
              })}
            </div>
          )}
        </section>

        {/* Student Details from Sheet */}
        {detailEntries.length > 0 && (
          <section className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
            <div className="flex items-center gap-2 mb-4">
              <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500" />
              <h2 className="text-base font-bold text-slate-900">
                Student Details
              </h2>
            </div>
            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-4">
              {detailEntries.map(([key, value]) => (
                <div key={key} className="border-t border-slate-100 pt-2.5">
                  <dt className="text-xs text-slate-500 truncate">{key}</dt>
                  <dd className="text-sm font-semibold text-slate-900 mt-0.5 break-words">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </main>
    </div>
  );
}
