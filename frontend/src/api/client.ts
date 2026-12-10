import type {
  BackupPayload,
  CreateReleaseRunPayload,
  CreateRepoPayload,
  HealthInfo,
  NoteKind,
  NotePhase,
  NoteStatus,
  ReleaseNote,
  ReleaseRun,
  Repository,
  SaveNotePayload,
  StatusFilter,
} from '../types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let message = `İstek başarısız (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string; detail?: string };
      if (body.error) message = body.error;
      else if (body.detail) message = body.detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const api = {
  health: () => request<HealthInfo>('/api/health'),

  getTargetDbs: () => request<string[]>('/api/meta/target-dbs'),

  getRepos: () => request<Repository[]>('/api/repos'),

  createRepo: (payload: CreateRepoPayload) =>
    request<Repository>('/api/repos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRepo: (id: string, payload: CreateRepoPayload) =>
    request<Repository>(`/api/repos/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteRepo: (id: string) =>
    request<void>(`/api/repos/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getNotes: (params: {
    repoId?: string | null;
    status?: StatusFilter;
    phase?: NotePhase | null;
    kind?: NoteKind | null;
    q?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.repoId) qs.set('repoId', params.repoId);
    if (params.status) qs.set('status', params.status);
    if (params.phase) qs.set('phase', params.phase);
    if (params.kind) qs.set('kind', params.kind);
    if (params.q && params.q.trim()) qs.set('q', params.q.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<ReleaseNote[]>(`/api/notes${suffix}`);
  },

  createNote: (payload: SaveNotePayload) =>
    request<ReleaseNote>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateNote: (id: string, payload: SaveNotePayload) =>
    request<ReleaseNote>(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  reorderNotes: (phase: NotePhase, orderedIds: string[]) =>
    request<{ reordered: number }>('/api/notes/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ phase, orderedIds }),
    }),

  updateNoteStatus: (id: string, status: NoteStatus) =>
    request<ReleaseNote>(`/api/notes/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  duplicateNote: (id: string) =>
    request<ReleaseNote>(`/api/notes/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
    }),

  deleteNote: (id: string) =>
    request<void>(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getReleaseChecklist: (repoIds: string[], includeStageOk = true) =>
    request<ReleaseNote[]>('/api/release/checklist', {
      method: 'POST',
      body: JSON.stringify({ repoIds, includeStageOk }),
    }),

  getReleaseRuns: () => request<ReleaseRun[]>('/api/release-runs'),

  createReleaseRun: (payload: CreateReleaseRunPayload) =>
    request<ReleaseRun>('/api/release-runs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteReleaseRun: (id: string) =>
    request<void>(`/api/release-runs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  exportBackup: () => request<BackupPayload>('/api/backup/export'),

  importBackup: (payload: BackupPayload, mode: 'merge' | 'replace' = 'merge') =>
    request<{ importedRepos: number; importedNotes: number }>('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify({ mode, payload }),
    }),

  seedDemo: () =>
    request<{ importedRepos: number; importedNotes: number }>('/api/demo/seed', {
      method: 'POST',
    }),

  openExternal: (url: string) =>
    request<{ opened: boolean }>('/api/system/open-external', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
};
