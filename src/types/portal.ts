export type AdminRole = 'school' | 'block' | 'collector_ceo';

export interface SubjectMark {
  subject: string;
  mark: number | null;
  rawValue: string;
  maxMark: number;
  passed: boolean;
}

export interface StudentRecord {
  rowIndex: number;
  id: string;
  name: string;
  rollNumber: string;
  schoolName: string;
  schoolCode: string;
  blockName: string;
  className: string;
  section: string;
  userId: string;
  subjects: SubjectMark[];
  totalMarks: number;
  maxTotalMarks: number;
  percentage: number;
  explicitResult: 'PASS' | 'FAIL' | null;
  computedResult: 'PASS' | 'FAIL';
  details: Record<string, string>;
}

export interface SchoolRecord {
  schoolCode: string;
  schoolName: string;
  blockName: string;
  metadata: Record<string, string>;
}

export interface AdminAccountPublic {
  userId: string;
  role: AdminRole;
  displayName: string;
  schoolScope: string;
  schoolCode: string;
  blockScope: string;
  metadata: Record<string, string>;
}

export interface ChatbotLink {
  id: string;
  title: string;
  url: string;
  description: string;
  hostname: string;
}

export interface PortalMeta {
  mainTitle: string;
  studentCount: number;
  schoolCount: number;
  blockCount: number;
  linkCount: number;
  lastSyncedAt: string;
}

export interface StudentSessionData {
  kind: 'student';
  token: string;
  student: StudentRecord;
  schoolRank: number;
  schoolSize: number;
  subjectAverages: Record<string, number>;
  chatbotLinks: ChatbotLink[];
}

export interface AdminSessionData {
  kind: 'admin';
  token: string;
  account: AdminAccountPublic;
  students: StudentRecord[];
  schools: SchoolRecord[];
  hasExplicitResultColumn: boolean;
  lastSyncedAt: string;
}

export type PortalSession = StudentSessionData | AdminSessionData;
