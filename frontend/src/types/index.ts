export type NotePhase = 'pre' | 'during' | 'post';
export type NoteKind = 'sql' | 'sp' | 'sql_job' | 'cli' | 'config' | 'manual';
export type NoteStatus = 'pending' | 'stage_ok' | 'live_ok';
export type ScriptLanguage = 'sql' | 'pgsql' | 'bash' | 'powershell' | 'json' | 'yaml' | 'text';
export type StatusFilter = 'active' | 'pending' | 'stage_ok' | 'live_ok' | 'all';
export type ThemeMode = 'light' | 'dark';
export type ActiveView = 'workspace' | 'release' | 'history';

export interface Repository {
  id: string;
  name: string;
  description: string;
  color: string;
  repoUrl: string;
  createdAt: string;
  updatedAt: string;
  pendingCount: number;
  stageOkCount: number;
  liveOkCount: number;
  preActiveCount: number;
  duringActiveCount: number;
  postActiveCount: number;
  destructiveActiveCount: number;
}

export interface ReleaseNote {
  id: string;
  repoId: string;
  repoName: string;
  repoColor: string;
  title: string;
  description: string;
  phase: NotePhase;
  kind: NoteKind;
  status: NoteStatus;
  targetDb: string;
  scriptContent: string;
  scriptLanguage: ScriptLanguage;
  rollbackContent: string;
  isDestructive: boolean;
  warningNote: string;
  ticketUrl: string;
  branchName: string;
  sortOrder: number;
  stageCompletedAt: string | null;
  liveCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRepoPayload {
  name: string;
  description?: string;
  color?: string;
  repoUrl?: string;
}

export interface SaveNotePayload {
  repoId: string;
  title: string;
  description?: string;
  phase: NotePhase;
  kind: NoteKind;
  status: NoteStatus;
  targetDb: string;
  scriptContent: string;
  scriptLanguage: ScriptLanguage;
  rollbackContent: string;
  isDestructive: boolean;
  warningNote: string;
  ticketUrl: string;
  branchName: string;
  sortOrder?: number;
}

export interface ReleaseRunItemSnapshot {
  noteId: string;
  repoName: string;
  repoColor: string;
  title: string;
  phase: NotePhase;
  kind: NoteKind;
  targetDb: string;
  status: NoteStatus;
  scriptContent: string;
  scriptLanguage: ScriptLanguage;
  rollbackContent: string;
  isDestructive: boolean;
  warningNote: string;
  ticketUrl: string;
  branchName: string;
}

export interface ReleaseRun {
  id: string;
  title: string;
  summary: string;
  repoNames: string[];
  items: ReleaseRunItemSnapshot[];
  totalCount: number;
  completedCount: number;
  completedAt: string;
}

export interface CreateReleaseRunPayload {
  title?: string;
  summary?: string;
  items: ReleaseRunItemSnapshot[];
}

export interface HealthInfo {
  status: string;
  dbPath: string;
  repoCount: number;
  activeNoteCount: number;
  liveNoteCount: number;
  releaseRunCount: number;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  repositories: Array<{
    id: string;
    name: string;
    description: string;
    color: string;
    repoUrl: string;
    createdAt: string;
    updatedAt: string;
  }>;
  notes: Array<{
    id: string;
    repoId: string;
    title: string;
    description: string;
    phase: string;
    kind: string;
    status: string;
    targetDb?: string;
    scriptContent: string;
    scriptLanguage: string;
    rollbackContent: string;
    isDestructive: boolean;
    warningNote: string;
    ticketUrl: string;
    branchName: string;
    sortOrder: number;
    stageCompletedAt: string | null;
    liveCompletedAt: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  releaseRuns?: ReleaseRun[];
}
