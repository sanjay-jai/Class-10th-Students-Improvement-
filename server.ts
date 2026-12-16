import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AdminAccountPublic,
  AdminRole,
  ChatbotLink,
  PortalMeta,
  SchoolRecord,
  StudentRecord,
  SubjectMark,
} from './src/types/portal.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAIN_SPREADSHEET_ID = '1mVwbXQ6C_nuPKJXo-DHC8oWUcxsJ6Yp_qXW68QD9tpM';
const CHATBOT_LINKS_ID = '1XwLnJJmZ0FyzFpLa-OiMSgQjI-895lwkq7bplB5rgVY';
const DEFAULT_PASS_MARK = 35;
const CACHE_TTL_MS = 60_000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface InternalAdminAccount extends AdminAccountPublic {
  password: string;
}

interface InternalStudentRecord extends StudentRecord {
  password: string;
}

interface CachedDataset {
  mainTitle: string;
  students: InternalStudentRecord[];
  schools: SchoolRecord[];
  admins: InternalAdminAccount[];
  chatbotLinks: ChatbotLink[];
  hasExplicitResultColumn: boolean;
  lastSyncedAt: string;
  fetchedAt: number;
}

interface SessionTokenPayload {
  kind: 'student' | 'admin';
  userId: string;
  role?: AdminRole;
  exp: number;
}

interface GvizCell {
  v?: string | number | boolean | null;
  f?: string;
}

interface GvizResponse {
  table?: {
    cols?: Array<{ id?: string; label?: string; type?: string }>;
    rows?: Array<{ c?: Array<GvizCell | null> }>;
  };
}

let cachedData: CachedDataset | null = null;
let inflightLoad: Promise<CachedDataset> | null = null;

function normalizeCompare(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function sanitizeHttpUrl(raw: string): { url: string; hostname: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = trimmed.startsWith('www.') ? `https://${trimmed}` : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return {
      url: parsed.toString(),
      hostname: parsed.hostname.replace(/^www\./, ''),
    };
  } catch {
    return null;
  }
}

function cellToString(cell: GvizCell | null | undefined): string {
  if (!cell || cell.v === null || cell.v === undefined) return '';
  if (typeof cell.v === 'number') {
    return Number.isFinite(cell.v) ? String(cell.v) : '';
  }
  return String(cell.v).trim();
}

function parseGvizJson(rawText: string): { headers: string[]; rows: string[][] } {
  const start = rawText.indexOf('{');
  const end = rawText.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return { headers: [], rows: [] };
  }
  const parsed = JSON.parse(rawText.slice(start, end + 1)) as GvizResponse;
  const cols = parsed.table?.cols ?? [];
  const rawRows = parsed.table?.rows ?? [];

  const colLabels = cols.map((c) => (c.label ?? '').trim());
  const hasRealLabels = colLabels.some(
    (l) => l !== '' && !/^[A-Z]{1,2}$/.test(l)
  );

  const matrix = rawRows
    .map((r) => cols.map((_, idx) => cellToString(r.c?.[idx])))
    .filter((r) => r.some((cell) => cell !== ''));

  if (hasRealLabels) {
    const headers = colLabels.map((l, idx) => l || `Column ${idx + 1}`);
    return { headers, rows: matrix };
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = matrix[0].map((h, idx) => h || `Column ${idx + 1}`);
  return { headers, rows: matrix.slice(1) };
}

function findColumnIndex(headers: string[], patterns: RegExp[]): number {
  const norms = headers.map(normalizeHeader);
  for (const pat of patterns) {
    const idx = norms.findIndex((h) => pat.test(h));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parsePassFailValue(raw: string): 'PASS' | 'FAIL' | null {
  const val = raw.trim().toUpperCase();
  if (!val) return null;
  if (val === 'PASS' || val === 'PASSED' || val === 'P') return 'PASS';
  if (val === 'FAIL' || val === 'FAILED' || val === 'F') return 'FAIL';
  if (val.includes('PASS')) return 'PASS';
  if (val.includes('FAIL')) return 'FAIL';
  return null;
}

function parseStudentsTable(
  headers: string[],
  rows: string[][]
): { students: InternalStudentRecord[]; hasExplicitResultColumn: boolean } {
  if (headers.length < 3 || rows.length === 0) {
    return { students: [], hasExplicitResultColumn: false };
  }

  // Last two columns hold User ID and Password per user specification
  const userIdCol = headers.length - 2;
  const passwordCol = headers.length - 1;
  const contentHeaders = headers.slice(0, userIdCol);

  const nameCol = findColumnIndex(contentHeaders, [
    /^student\s*name$/,
    /^name$/,
    /^full\s*name$/,
  ]);
  const rollCol = findColumnIndex(contentHeaders, [
    /^emis/,
    /^roll\s*no$/,
    /^roll/,
    /^reg/,
    /^admission/,
    /^student\s*id$/,
  ]);
  const schoolNameCol = findColumnIndex(contentHeaders, [
    /^sch\s*name$/,
    /^school\s*name$/,
    /^school$/,
    /sch\s*name/,
    /school/,
  ]);
  const schoolCodeCol = findColumnIndex(contentHeaders, [
    /^unique\s*code$/,
    /^udise/,
    /^school\s*code$/,
  ]);
  const blockCol = findColumnIndex(contentHeaders, [
    /^blocks?$/,
    /^block\s*name$/,
    /block/,
    /taluk/,
  ]);
  const classCol = findColumnIndex(contentHeaders, [
    /^class$/,
    /^std$/,
    /^standard$/,
  ]);
  const sectionCol = findColumnIndex(contentHeaders, [/^section$/, /^sec$/]);
  const totalCol = findColumnIndex(contentHeaders, [
    /^total$/,
    /^grand\s*total$/,
    /^total\s*marks$/,
  ]);
  const maxTotalCol = findColumnIndex(contentHeaders, [
    /^max\s*total$/,
    /^max\s*marks$/,
  ]);
  const pctCol = findColumnIndex(contentHeaders, [
    /^percentage$/,
    /^percent$/,
    /^pct$/,
  ]);
  const resultCol = findColumnIndex(contentHeaders, [
    /^pass\s*fail$/,
    /^result$/,
    /^status$/,
  ]);

  // Detect paired (SubjectLabelCol, MARKxx) columns or direct numeric subject columns
  const pairedMarkCols: Array<{ markCol: number; labelCol: number | null }> = [];
  const labelColsUsedAsSubject = new Set<number>();
  const reservedCols = new Set<number>(
    [
      nameCol,
      rollCol,
      schoolNameCol,
      schoolCodeCol,
      blockCol,
      classCol,
      sectionCol,
      totalCol,
      maxTotalCol,
      pctCol,
      resultCol,
    ].filter((i) => i >= 0)
  );

  for (let col = 0; col < contentHeaders.length; col++) {
    if (reservedCols.has(col)) continue;
    const norm = normalizeHeader(contentHeaders[col]);
    const isGenericMarkHeader = /^mark\s*\d+$/.test(norm);

    let numericCount = 0;
    let nonEmptyCount = 0;
    for (let r = 0; r < Math.min(rows.length, 40); r++) {
      const val = (rows[r][col] ?? '').trim();
      if (!val) continue;
      nonEmptyCount++;
      if (!Number.isNaN(Number(val)) || /^(ab|absent|-)$/i.test(val)) {
        numericCount++;
      }
    }

    if (nonEmptyCount > 0 && numericCount / nonEmptyCount >= 0.6) {
      // Check if immediately preceding column holds subject names (e.g. Language -> MARK01)
      let labelCol: number | null = null;
      if (col > 0 && !reservedCols.has(col - 1)) {
        const prevNorm = normalizeHeader(contentHeaders[col - 1]);
        const isPrevMeta = /^(sex|gender|management|medium|dob|date)$/.test(prevNorm);
        let prevTextCount = 0;
        let prevNonEmpty = 0;
        for (let r = 0; r < Math.min(rows.length, 40); r++) {
          const pv = (rows[r][col - 1] ?? '').trim();
          if (!pv) continue;
          prevNonEmpty++;
          if (Number.isNaN(Number(pv))) prevTextCount++;
        }
        if (
          !isPrevMeta &&
          prevNonEmpty > 0 &&
          prevTextCount / prevNonEmpty >= 0.8 &&
          (isGenericMarkHeader || prevTextCount > 0)
        ) {
          labelCol = col - 1;
          labelColsUsedAsSubject.add(col - 1);
        }
      }
      pairedMarkCols.push({ markCol: col, labelCol });
    }
  }

  let hasExplicitResultColumn = resultCol >= 0;

  const students: InternalStudentRecord[] = rows.map((row, idx) => {
    const userId = (row[userIdCol] ?? '').trim();
    const password = (row[passwordCol] ?? '').trim();

    const details: Record<string, string> = {};
    const markColSet = new Set(pairedMarkCols.map((p) => p.markCol));
    for (let c = 0; c < contentHeaders.length; c++) {
      if (markColSet.has(c) || labelColsUsedAsSubject.has(c)) continue;
      const val = (row[c] ?? '').trim();
      if (val) {
        details[contentHeaders[c]] = val;
      }
    }

    const subjects: SubjectMark[] = pairedMarkCols.map(({ markCol, labelCol }) => {
      const subjectLabel =
        (labelCol !== null ? (row[labelCol] ?? '').trim() : '') ||
        contentHeaders[markCol];
      const rawValue = (row[markCol] ?? '').trim();
      const parsed =
        rawValue !== '' && !Number.isNaN(Number(rawValue))
          ? Number(rawValue)
          : null;
      const maxMark = parsed !== null && parsed > 100 ? 200 : 100;
      const passed = parsed !== null ? parsed >= DEFAULT_PASS_MARK : false;
      return {
        subject: subjectLabel,
        mark: parsed,
        rawValue: rawValue || '—',
        maxMark,
        passed,
      };
    });

    const computedSum = subjects.reduce((acc, s) => acc + (s.mark ?? 0), 0);
    const computedMax = subjects.reduce((acc, s) => acc + s.maxMark, 0);

    const parsedTotal =
      totalCol >= 0 && row[totalCol] && !Number.isNaN(Number(row[totalCol]))
        ? Number(row[totalCol])
        : computedSum;
    const parsedMaxTotal =
      maxTotalCol >= 0 &&
      row[maxTotalCol] &&
      !Number.isNaN(Number(row[maxTotalCol]))
        ? Number(row[maxTotalCol])
        : computedMax > 0
        ? computedMax
        : subjects.length * 100;

    const parsedPct =
      pctCol >= 0 &&
      row[pctCol] &&
      !Number.isNaN(Number(row[pctCol].replace('%', '')))
        ? Number(row[pctCol].replace('%', ''))
        : parsedMaxTotal > 0
        ? Number(((parsedTotal / parsedMaxTotal) * 100).toFixed(2))
        : 0;

    const explicitResult =
      resultCol >= 0 ? parsePassFailValue(row[resultCol] ?? '') : null;

    const computedResult: 'PASS' | 'FAIL' =
      explicitResult ??
      (subjects.length > 0 && subjects.every((s) => s.passed) ? 'PASS' : 'FAIL');

    const rollNumber =
      (rollCol >= 0 ? row[rollCol] : '') || userId || `STU-${idx + 1}`;
    const name =
      (nameCol >= 0 ? row[nameCol] : '') || userId || `Student ${idx + 1}`;
    const schoolName =
      (schoolNameCol >= 0 ? row[schoolNameCol] : '') || 'Unassigned School';
    const schoolCode = (schoolCodeCol >= 0 ? row[schoolCodeCol] : '') || '';
    const blockName =
      (blockCol >= 0 ? row[blockCol] : '') || 'General Block';
    const className = (classCol >= 0 ? row[classCol] : '') || '';
    const section = (sectionCol >= 0 ? row[sectionCol] : '') || '';

    return {
      rowIndex: idx + 1,
      id: userId || rollNumber || `row-${idx + 1}`,
      name,
      rollNumber,
      schoolName,
      schoolCode,
      blockName,
      className,
      section,
      userId,
      password,
      subjects,
      totalMarks: parsedTotal,
      maxTotalMarks: parsedMaxTotal,
      percentage: parsedPct,
      explicitResult,
      computedResult,
      details,
    };
  });

  if (students.every((s) => s.explicitResult === null)) {
    hasExplicitResultColumn = false;
  }

  return { students, hasExplicitResultColumn };
}

function parseSchoolsTable(
  headers: string[],
  rows: string[][]
): { schools: SchoolRecord[]; schoolAdmins: InternalAdminAccount[] } {
  const codeCol = findColumnIndex(headers, [
    /^udise/,
    /^unique\s*code$/,
    /^school\s*code$/,
    /^code$/,
  ]);
  const nameCol = findColumnIndex(headers, [
    /^school\s*name$/,
    /^sch\s*name$/,
    /^school$/,
    /school\s*name/,
  ]);
  const blockCol = findColumnIndex(headers, [
    /^block\s*name$/,
    /^blocks?$/,
    /block/,
  ]);
  const userCol = findColumnIndex(headers, [
    /^username$/,
    /^user\s*id$/,
    /^userid$/,
    /^login/,
  ]);
  const passCol = findColumnIndex(headers, [/^password$/, /^pass$/, /^pwd$/]);

  const schools: SchoolRecord[] = [];
  const schoolAdmins: InternalAdminAccount[] = [];

  for (const row of rows) {
    const schoolName = (nameCol >= 0 ? row[nameCol] : row[1] || row[0] || '').trim();
    if (!schoolName) continue;
    const schoolCode = (codeCol >= 0 ? row[codeCol] : '').trim();
    const blockName = (blockCol >= 0 ? row[blockCol] : '').trim() || 'General Block';

    const metadata: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (idx !== passCol && idx !== userCol && row[idx]) {
        metadata[h] = row[idx];
      }
    });

    schools.push({
      schoolCode,
      schoolName,
      blockName,
      metadata,
    });

    const userId = (userCol >= 0 ? row[userCol] : '').trim();
    const password = (passCol >= 0 ? row[passCol] : '').trim();
    if (userId && password) {
      schoolAdmins.push({
        userId,
        password,
        role: 'school',
        displayName: schoolName,
        schoolScope: schoolName,
        schoolCode,
        blockScope: blockName,
        metadata,
      });
    }
  }

  return { schools, schoolAdmins };
}

function parseLoginTable(
  headers: string[],
  rows: string[][]
): InternalAdminAccount[] {
  const roleCol = findColumnIndex(headers, [
    /^roles?$/,
    /^designation$/,
    /^type$/,
    /^level$/,
  ]);
  const userCol = findColumnIndex(headers, [
    /^user\s*id$/,
    /^userid$/,
    /^username$/,
    /^login/,
  ]);
  const passCol = findColumnIndex(headers, [/^password$/, /^pass$/, /^pwd$/]);

  const accounts: InternalAdminAccount[] = [];
  for (const row of rows) {
    const rawRole = (roleCol >= 0 ? row[roleCol] : row[0] || '').trim();
    const userId = (userCol >= 0 ? row[userCol] : row[1] || '').trim();
    const password = (passCol >= 0 ? row[passCol] : row[2] || '').trim();
    if (!userId || !password) continue;

    const norm = normalizeHeader(rawRole);
    let role: AdminRole = 'block';
    let blockScope = rawRole;
    let displayName = rawRole;

    if (
      norm.includes('collector') ||
      norm.includes('ceo') ||
      norm.includes('district') ||
      norm.includes('chief')
    ) {
      role = 'collector_ceo';
      blockScope = '';
      displayName = rawRole || 'Collector / CEO';
    } else if (norm.includes('school') || norm.includes('hm')) {
      role = 'school';
    } else {
      role = 'block';
      blockScope = rawRole;
      displayName = `${rawRole} Block`;
    }

    accounts.push({
      userId,
      password,
      role,
      displayName,
      schoolScope: '',
      schoolCode: '',
      blockScope,
      metadata: { Role: rawRole },
    });
  }
  return accounts;
}

function parseChatbotLinksFromDoc(text: string): ChatbotLink[] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const links: ChatbotLink[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const urlMatch = line.match(/https?:\/\/\S+/i);
    if (!urlMatch) continue;

    const safe = sanitizeHttpUrl(urlMatch[0]);
    if (!safe || seen.has(safe.url)) continue;

    let rawTitle = line
      .slice(0, urlMatch.index)
      .replace(/[\s\-–—:|]+$/g, '')
      .replace(/\s+link$/i, '')
      .trim();

    seen.add(safe.url);
    links.push({
      id: `chatbot-link-${links.length + 1}`,
      title: rawTitle || safe.hostname,
      url: safe.url,
      description: 'NotebookLM Resource',
      hostname: safe.hostname,
    });
  }

  return links.slice(0, 5);
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Upstream request failed (${res.status}) for ${url}`);
  }
  return await res.text();
}

async function loadDataset(force = false): Promise<CachedDataset> {
  if (
    !force &&
    cachedData &&
    Date.now() - cachedData.fetchedAt < CACHE_TTL_MS
  ) {
    return cachedData;
  }
  if (!force && inflightLoad) {
    return inflightLoad;
  }

  inflightLoad = (async () => {
    const [htmlView, docText] = await Promise.all([
      fetchText(
        `https://docs.google.com/spreadsheets/d/${MAIN_SPREADSHEET_ID}/htmlview`
      ),
      fetchText(
        `https://docs.google.com/document/d/${CHATBOT_LINKS_ID}/export?format=txt`
      ),
    ]);

    const titleMatch = htmlView.match(/<title>([^<]+)<\/title>/i);
    const mainTitle = titleMatch
      ? titleMatch[1].replace(/\s*-\s*Google Sheets\s*$/i, '').trim()
      : 'Academic Portal';

    const tabMatches = [
      ...htmlView.matchAll(
        /items\.push\(\{name:\s*"([^"]+)",\s*pageUrl:\s*"[^"]*",\s*gid:\s*"(\d+)"/g
      ),
    ];

    const tabs =
      tabMatches.length > 0
        ? tabMatches.map((m) => ({ name: m[1], gid: m[2] }))
        : [{ name: 'Sheet1', gid: '0' }];

    const tabPayloads = await Promise.all(
      tabs.map(async (t) => {
        const raw = await fetchText(
          `https://docs.google.com/spreadsheets/d/${MAIN_SPREADSHEET_ID}/gviz/tq?tqx=out:json&gid=${t.gid}`
        );
        return {
          name: t.name,
          ...parseGvizJson(raw),
        };
      })
    );

    let students: InternalStudentRecord[] = [];
    let hasExplicitResultColumn = false;
    let schools: SchoolRecord[] = [];
    let admins: InternalAdminAccount[] = [];

    for (const tab of tabPayloads) {
      const lower = tab.name.toLowerCase();
      if (lower.includes('student') || (students.length === 0 && tab.headers.length >= 10)) {
        const parsed = parseStudentsTable(tab.headers, tab.rows);
        students = parsed.students;
        hasExplicitResultColumn = parsed.hasExplicitResultColumn;
      } else if (lower.includes('school')) {
        const parsed = parseSchoolsTable(tab.headers, tab.rows);
        schools = [...schools, ...parsed.schools];
        admins = [...admins, ...parsed.schoolAdmins];
      } else if (lower.includes('login') || lower.includes('admin')) {
        admins = [...admins, ...parseLoginTable(tab.headers, tab.rows)];
      }
    }

    // Ensure every school appearing in student rows exists in schools[]
    const schoolByCode = new Map<string, SchoolRecord>();
    const schoolByName = new Map<string, SchoolRecord>();
    for (const sc of schools) {
      if (sc.schoolCode) schoolByCode.set(normalizeCompare(sc.schoolCode), sc);
      if (sc.schoolName) schoolByName.set(normalizeCompare(sc.schoolName), sc);
    }

    for (const st of students) {
      const matched =
        (st.schoolCode && schoolByCode.get(normalizeCompare(st.schoolCode))) ||
        schoolByName.get(normalizeCompare(st.schoolName));
      if (!matched && st.schoolName) {
        const added: SchoolRecord = {
          schoolCode: st.schoolCode,
          schoolName: st.schoolName,
          blockName: st.blockName,
          metadata: {},
        };
        schools.push(added);
        if (added.schoolCode) schoolByCode.set(normalizeCompare(added.schoolCode), added);
        schoolByName.set(normalizeCompare(added.schoolName), added);
      }
    }

    const chatbotLinks = parseChatbotLinksFromDoc(docText);
    const nextData: CachedDataset = {
      mainTitle,
      students,
      schools,
      admins,
      chatbotLinks,
      hasExplicitResultColumn,
      lastSyncedAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      fetchedAt: Date.now(),
    };
    cachedData = nextData;
    return nextData;
  })().finally(() => {
    inflightLoad = null;
  });

  return inflightLoad;
}

function signSessionToken(payload: SessionTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function stripStudentSecret(s: InternalStudentRecord): StudentRecord {
  const { password: _pwd, ...rest } = s;
  return rest;
}

function stripAdminSecret(a: InternalAdminAccount): AdminAccountPublic {
  const { password: _pwd, ...rest } = a;
  return rest;
}

function buildStudentPayload(
  data: CachedDataset,
  matched: InternalStudentRecord,
  token: string
) {
  const schoolPeers = data.students.filter(
    (s) =>
      (matched.schoolCode &&
        s.schoolCode &&
        normalizeCompare(s.schoolCode) === normalizeCompare(matched.schoolCode)) ||
      normalizeCompare(s.schoolName) === normalizeCompare(matched.schoolName)
  );
  const sorted = [...schoolPeers].sort((a, b) => b.totalMarks - a.totalMarks);
  const rankIdx = sorted.findIndex((s) => s.userId === matched.userId);

  const subjectAverages: Record<string, number> = {};
  for (const subj of matched.subjects) {
    const marks = schoolPeers
      .map((p) => p.subjects.find((ps) => ps.subject === subj.subject)?.mark)
      .filter((m): m is number => m !== null && m !== undefined);
    subjectAverages[subj.subject] =
      marks.length > 0
        ? Math.round((marks.reduce((a, b) => a + b, 0) / marks.length) * 10) / 10
        : 0;
  }

  return {
    kind: 'student' as const,
    token,
    student: stripStudentSecret(matched),
    schoolRank: rankIdx >= 0 ? rankIdx + 1 : 1,
    schoolSize: schoolPeers.length || 1,
    subjectAverages,
    chatbotLinks: data.chatbotLinks,
  };
}

function buildAdminPayload(
  data: CachedDataset,
  account: InternalAdminAccount,
  token: string
) {
  let scopedStudents: InternalStudentRecord[];
  let scopedSchools: SchoolRecord[];

  if (account.role === 'collector_ceo') {
    scopedStudents = data.students;
    scopedSchools = data.schools;
  } else if (account.role === 'block') {
    const targetBlock = normalizeCompare(account.blockScope);
    scopedStudents = data.students.filter(
      (s) => normalizeCompare(s.blockName) === targetBlock
    );
    scopedSchools = data.schools.filter(
      (sc) => normalizeCompare(sc.blockName) === targetBlock
    );
  } else {
    const targetCode = normalizeCompare(account.schoolCode);
    const targetName = normalizeCompare(account.schoolScope);
    scopedStudents = data.students.filter(
      (s) =>
        (targetCode &&
          s.schoolCode &&
          normalizeCompare(s.schoolCode) === targetCode) ||
        normalizeCompare(s.schoolName) === targetName
    );
    scopedSchools = data.schools.filter(
      (sc) =>
        (targetCode &&
          sc.schoolCode &&
          normalizeCompare(sc.schoolCode) === targetCode) ||
        normalizeCompare(sc.schoolName) === targetName
    );
  }

  return {
    kind: 'admin' as const,
    token,
    account: stripAdminSecret(account),
    students: scopedStudents.map(stripStudentSecret),
    schools: scopedSchools,
    hasExplicitResultColumn: data.hasExplicitResultColumn,
    lastSyncedAt: data.lastSyncedAt,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/portal-meta', async (_req, res) => {
    try {
      const data = await loadDataset(false);
      const blocks = new Set(data.students.map((s) => normalizeCompare(s.blockName)));
      const meta: PortalMeta = {
        mainTitle: data.mainTitle,
        studentCount: data.students.length,
        schoolCount: data.schools.length,
        blockCount: blocks.size,
        linkCount: data.chatbotLinks.length,
        lastSyncedAt: data.lastSyncedAt,
      };
      res.json(meta);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error ? err.message : 'Unable to load Google Sheets data.',
      });
    }
  });

  app.post('/api/sync', async (req, res) => {
    try {
      const data = await loadDataset(true);
      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        const token = authHeader.slice(7).trim();
        const payload = verifySessionToken(token);
        if (payload?.kind === 'student') {
          const matched = data.students.find(
            (s) => normalizeCompare(s.userId) === normalizeCompare(payload.userId)
          );
          if (matched) {
            res.json({ session: buildStudentPayload(data, matched, token) });
            return;
          }
        } else if (payload?.kind === 'admin') {
          const account = data.admins.find(
            (a) =>
              a.role === payload.role &&
              normalizeCompare(a.userId) === normalizeCompare(payload.userId)
          );
          if (account) {
            res.json({ session: buildAdminPayload(data, account, token) });
            return;
          }
        }
      }
      const blocks = new Set(data.students.map((s) => normalizeCompare(s.blockName)));
      res.json({
        meta: {
          mainTitle: data.mainTitle,
          studentCount: data.students.length,
          schoolCount: data.schools.length,
          blockCount: blocks.size,
          linkCount: data.chatbotLinks.length,
          lastSyncedAt: data.lastSyncedAt,
        },
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Sync failed.',
      });
    }
  });

  app.post('/api/login/student', async (req, res) => {
    const userId = String(req.body?.userId ?? '').trim();
    const password = String(req.body?.password ?? '').trim();

    if (!userId || !password) {
      res.status(400).json({ error: 'Enter User ID and Password.' });
      return;
    }

    try {
      const data = await loadDataset(false);
      const matched = data.students.find(
        (s) =>
          normalizeCompare(s.userId) === normalizeCompare(userId) &&
          s.password === password
      );

      if (!matched) {
        res.status(401).json({ error: 'Invalid Student User ID or Password.' });
        return;
      }

      const token = signSessionToken({
        kind: 'student',
        userId: matched.userId,
        exp: Date.now() + SESSION_TTL_MS,
      });

      res.json(buildStudentPayload(data, matched, token));
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Login service unavailable.',
      });
    }
  });

  app.post('/api/login/admin', async (req, res) => {
    const role = String(req.body?.role ?? '').trim() as AdminRole;
    const userId = String(req.body?.userId ?? '').trim();
    const password = String(req.body?.password ?? '').trim();

    if (!userId || !password) {
      res.status(400).json({ error: 'Enter User ID and Password.' });
      return;
    }

    try {
      const data = await loadDataset(false);
      const matchedInRole = data.admins.find(
        (a) =>
          a.role === role &&
          normalizeCompare(a.userId) === normalizeCompare(userId) &&
          a.password === password
      );

      if (!matchedInRole) {
        const otherRole = data.admins.find(
          (a) =>
            normalizeCompare(a.userId) === normalizeCompare(userId) &&
            a.password === password
        );
        if (otherRole) {
          const label =
            otherRole.role === 'collector_ceo'
              ? 'Collector / CEO'
              : otherRole.role === 'block'
              ? 'Block'
              : 'School';
          res.status(401).json({
            error: `Switch administrator type to "${label}" for this account.`,
          });
          return;
        }
        res.status(401).json({ error: 'Invalid Administrator User ID or Password.' });
        return;
      }

      const token = signSessionToken({
        kind: 'admin',
        userId: matchedInRole.userId,
        role: matchedInRole.role,
        exp: Date.now() + SESSION_TTL_MS,
      });

      res.json(buildAdminPayload(data, matchedInRole, token));
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Login service unavailable.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
