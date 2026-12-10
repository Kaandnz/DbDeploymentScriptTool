import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api/client';
import { BackupModal } from './components/BackupModal';
import type { CodeEditorTheme } from './components/CodeBlockEditor';
import { CommandPalette } from './components/CommandPalette';
import { NoteDetail } from './components/NoteDetail';
import { NoteList } from './components/NoteList';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { ReleaseHistory } from './components/ReleaseHistory';
import { ReleaseMode } from './components/ReleaseMode';
import { RepoModal } from './components/RepoModal';
import { Sidebar } from './components/Sidebar';
import { StatusConfirmModal } from './components/StatusConfirmModal';
import type {
  ActiveView,
  CreateReleaseRunPayload,
  CreateRepoPayload,
  NoteKind,
  NotePhase,
  NoteStatus,
  ReleaseNote,
  ReleaseRun,
  Repository,
  SaveNotePayload,
  StatusFilter,
  ThemeMode,
} from './types';

const THEME_STORAGE_KEY = 'gecis-notlari-theme';
const EDITOR_THEME_STORAGE_KEY = 'gecis-notlari-editor-theme';

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function loadInitialEditorTheme(): CodeEditorTheme {
  try {
    const saved = localStorage.getItem(EDITOR_THEME_STORAGE_KEY);
    if (saved === 'vscode-light-plus' || saved === 'vscode-dark-plus') return saved;
  } catch {
    // ignore storage errors
  }
  return 'vscode-dark-plus';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [editorTheme, setEditorTheme] = useState<CodeEditorTheme>(loadInitialEditorTheme);
  const [repos, setRepos] = useState<Repository[]>([]);
  const [notes, setNotes] = useState<ReleaseNote[]>([]);
  const [releaseRuns, setReleaseRuns] = useState<ReleaseRun[]>([]);
  const [targetDbSuggestions, setTargetDbSuggestions] = useState<string[]>([
    'MSSQL',
    'PostgreSQL',
    'Redis',
    'RabbitMQ',
  ]);
  const [allNotesForPalette, setAllNotesForPalette] = useState<ReleaseNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('workspace');
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [kindFilter, setKindFilter] = useState<NoteKind | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [repoModalOpen, setRepoModalOpen] = useState(false);
  const [editingRepo, setEditingRepo] = useState<Repository | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [pendingStatusConfirm, setPendingStatusConfirm] = useState<{
    note: ReleaseNote;
    nextStatus: NoteStatus;
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const [confirmingStatus, setConfirmingStatus] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(EDITOR_THEME_STORAGE_KEY, editorTheme);
    } catch {
      // ignore
    }
  }, [editorTheme]);

  const refreshRepos = useCallback(async () => {
    const data = await api.getRepos();
    setRepos(data);
    return data;
  }, []);

  const refreshTargetDbs = useCallback(async () => {
    try {
      const dbs = await api.getTargetDbs();
      if (dbs.length > 0) setTargetDbSuggestions(dbs);
    } catch {
      // keep defaults
    }
  }, []);

  const refreshReleaseRuns = useCallback(async () => {
    const runs = await api.getReleaseRuns();
    setReleaseRuns(runs);
    return runs;
  }, []);

  const refreshNotes = useCallback(async () => {
    const data = await api.getNotes({
      repoId: selectedRepoId,
      status: statusFilter,
      kind: kindFilter,
      q: searchQuery,
    });
    setNotes(data);
    setSelectedNoteId((current) => {
      if (current && data.some((n) => n.id === current)) return current;
      return data[0]?.id ?? null;
    });
    return data;
  }, [selectedRepoId, statusFilter, kindFilter, searchQuery]);

  const refreshPaletteNotes = useCallback(async () => {
    const data = await api.getNotes({ status: 'all' });
    setAllNotesForPalette(data);
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        setErrorBanner(null);
        await Promise.all([
          refreshRepos(),
          refreshNotes(),
          refreshTargetDbs(),
          refreshReleaseRuns(),
        ]);
      } catch (err) {
        if (active) {
          setErrorBanner(
            err instanceof Error ? err.message : 'Yerel veritabanına bağlanılamadı.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [refreshRepos, refreshNotes, refreshTargetDbs, refreshReleaseRuns]);

  // Live refresh when desktop window regains focus (picks up notes added via MCP immediately)
  useEffect(() => {
    const syncFromDb = () => {
      void Promise.all([
        refreshRepos(),
        refreshNotes(),
        refreshTargetDbs(),
        refreshReleaseRuns(),
      ]).catch(() => {
        // ignore transient errors during background focus sync
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncFromDb();
      }
    };

    window.addEventListener('focus', syncFromDb);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('focus', syncFromDb);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshRepos, refreshNotes, refreshTargetDbs, refreshReleaseRuns]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const target = e.target as HTMLElement | null;
      const isEditingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          !!target.closest('.monaco-editor'));

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        void refreshPaletteNotes();
        setCommandPaletteOpen((v) => !v);
        return;
      }

      if (mod && e.key.toLowerCase() === 'n') {
        if (repos.length > 0) {
          e.preventDefault();
          setQuickCaptureOpen(true);
        }
        return;
      }

      if (mod && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setActiveView((v) => (v === 'release' ? 'workspace' : 'release'));
        return;
      }

      if (
        !isEditingField &&
        activeView === 'workspace' &&
        !quickCaptureOpen &&
        !repoModalOpen &&
        !commandPaletteOpen &&
        !backupModalOpen &&
        notes.length > 0
      ) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const idx = notes.findIndex((n) => n.id === selectedNoteId);
          const nextIdx =
            e.key === 'ArrowDown'
              ? idx < notes.length - 1
                ? idx + 1
                : 0
              : idx > 0
                ? idx - 1
                : notes.length - 1;
          setSelectedNoteId(notes[nextIdx].id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    repos.length,
    activeView,
    quickCaptureOpen,
    repoModalOpen,
    commandPaletteOpen,
    backupModalOpen,
    notes,
    selectedNoteId,
    refreshPaletteNotes,
  ]);

  const selectedRepo = useMemo(
    () => repos.find((r) => r.id === selectedRepoId) ?? null,
    [repos, selectedRepoId]
  );

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  const handleSaveRepo = async (payload: CreateRepoPayload, editingId?: string) => {
    if (editingId) {
      await api.updateRepo(editingId, payload);
    } else {
      const created = await api.createRepo(payload);
      setSelectedRepoId(created.id);
      setActiveView('workspace');
    }
    await Promise.all([refreshRepos(), refreshNotes()]);
  };

  const handleDeleteRepo = async (id: string) => {
    await api.deleteRepo(id);
    if (selectedRepoId === id) {
      setSelectedRepoId(null);
    }
    await Promise.all([refreshRepos(), refreshNotes()]);
  };

  const handleCreateNote = async (payload: SaveNotePayload) => {
    const created = await api.createNote(payload);
    setActiveView('workspace');
    if (statusFilter === 'live_ok') {
      setStatusFilter('active');
    }
    if (selectedRepoId && selectedRepoId !== created.repoId) {
      setSelectedRepoId(created.repoId);
    }
    await Promise.all([refreshRepos(), refreshNotes(), refreshTargetDbs()]);
    setSelectedNoteId(created.id);
  };

  const handleSaveNote = async (id: string, payload: SaveNotePayload) => {
    const updated = await api.updateNote(id, payload);
    setNotes((prev) => prev.map((n) => (n.id === id ? updated : n)));
    await Promise.all([refreshRepos(), refreshTargetDbs()]);
  };

  const handleReorderPhase = async (phase: NotePhase, orderedIds: string[]) => {
    // Optimistic reorder in local state
    setNotes((prev) => {
      const orderMap = new Map<string, number>();
      orderedIds.forEach((id, idx) => orderMap.set(id, idx + 1));
      const updated = prev.map((n) =>
        orderMap.has(n.id) ? { ...n, phase, sortOrder: orderMap.get(n.id)! } : n
      );
      const phaseRank: Record<NotePhase, number> = { pre: 1, during: 2, post: 3 };
      return [...updated].sort((a, b) => {
        const pd = phaseRank[a.phase] - phaseRank[b.phase];
        if (pd !== 0) return pd;
        return a.sortOrder - b.sortOrder;
      });
    });
    await api.reorderNotes(phase, orderedIds);
    await Promise.all([refreshRepos(), refreshNotes()]);
  };

  const applyStatusChange = async (id: string, status: NoteStatus) => {
    const updated = await api.updateNoteStatus(id, status);
    setNotes((prev) => {
      const mapped = prev.map((n) => (n.id === id ? updated : n));
      if (statusFilter === 'active' && status === 'live_ok') {
        return mapped.filter((n) => n.id !== id);
      }
      if (statusFilter === 'live_ok' && status !== 'live_ok') {
        return mapped.filter((n) => n.id !== id);
      }
      if (statusFilter === 'stage_ok' && status !== 'stage_ok') {
        return mapped.filter((n) => n.id !== id);
      }
      return mapped;
    });
    await refreshRepos();
  };

  const handleStatusChange = (note: ReleaseNote, nextStatus: NoteStatus): Promise<boolean> => {
    if (note.status === nextStatus) return Promise.resolve(false);

    // Require explicit confirmation whenever promoting to Stage OK or Canlı OK
    const isPromotion =
      nextStatus === 'live_ok' || (nextStatus === 'stage_ok' && note.status === 'pending');

    if (!isPromotion) {
      return applyStatusChange(note.id, nextStatus).then(() => true);
    }

    return new Promise<boolean>((resolve) => {
      setPendingStatusConfirm({ note, nextStatus, resolve });
    });
  };

  const handleConfirmStatusModal = async () => {
    if (!pendingStatusConfirm) return;
    setConfirmingStatus(true);
    const { note, nextStatus, resolve } = pendingStatusConfirm;
    try {
      await applyStatusChange(note.id, nextStatus);
      setPendingStatusConfirm(null);
      resolve(true);
    } catch {
      setPendingStatusConfirm(null);
      resolve(false);
    } finally {
      setConfirmingStatus(false);
    }
  };

  const handleCancelStatusModal = () => {
    if (!pendingStatusConfirm) return;
    const { resolve } = pendingStatusConfirm;
    setPendingStatusConfirm(null);
    resolve(false);
  };

  const handleDuplicateNote = async (id: string) => {
    const copy = await api.duplicateNote(id);
    if (statusFilter === 'live_ok') {
      setStatusFilter('active');
    }
    await Promise.all([refreshRepos(), refreshNotes()]);
    setSelectedNoteId(copy.id);
  };

  const handleDeleteNote = async (id: string) => {
    await api.deleteNote(id);
    await Promise.all([refreshRepos(), refreshNotes()]);
  };

  const handleSaveReleaseRun = async (payload: CreateReleaseRunPayload) => {
    await api.createReleaseRun(payload);
    await refreshReleaseRuns();
  };

  const handleDeleteReleaseRun = async (id: string) => {
    await api.deleteReleaseRun(id);
    await refreshReleaseRuns();
  };

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    try {
      await api.seedDemo();
      setSelectedRepoId(null);
      setStatusFilter('active');
      await Promise.all([
        refreshRepos(),
        refreshNotes(),
        refreshTargetDbs(),
        refreshReleaseRuns(),
      ]);
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleJumpToNoteFromPalette = (note: ReleaseNote) => {
    setActiveView('workspace');
    setSelectedRepoId(null);
    setSearchQuery('');
    setKindFilter(null);
    setStatusFilter(note.status === 'live_ok' ? 'live_ok' : 'active');
    setSelectedNoteId(note.id);
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {errorBanner && (
        <div
          className="flex shrink-0 items-center justify-between px-4 py-2 text-[12px] font-medium"
          style={{
            backgroundColor: 'var(--status-danger-bg)',
            color: 'var(--status-danger)',
            borderBottom: '1px solid var(--status-danger-border)',
          }}
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => {
              setErrorBanner(null);
              void Promise.all([refreshRepos(), refreshNotes(), refreshReleaseRuns()]);
            }}
            className="underline"
          >
            Yeniden dene
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          repos={repos}
          releaseRunCount={releaseRuns.length}
          selectedRepoId={selectedRepoId}
          statusFilter={statusFilter}
          activeView={activeView}
          theme={theme}
          onSelectRepo={(id) => {
            setSelectedRepoId(id);
            setActiveView('workspace');
          }}
          onSelectStatusFilter={(status) => {
            setStatusFilter(status);
            setActiveView('workspace');
          }}
          onOpenReleaseMode={() => setActiveView('release')}
          onOpenHistory={() => {
            void refreshReleaseRuns();
            setActiveView('history');
          }}
          onOpenNewRepo={() => {
            setEditingRepo(null);
            setRepoModalOpen(true);
          }}
          onEditRepo={(repo) => {
            setEditingRepo(repo);
            setRepoModalOpen(true);
          }}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          onOpenCommandPalette={() => {
            void refreshPaletteNotes();
            setCommandPaletteOpen(true);
          }}
          onOpenBackupModal={() => setBackupModalOpen(true)}
        />

        {activeView === 'release' ? (
          <ReleaseMode
            repos={repos}
            editorTheme={editorTheme}
            onStatusChange={handleStatusChange}
            onSaveReleaseRun={handleSaveReleaseRun}
            onOpenHistory={() => {
              void refreshReleaseRuns();
              setActiveView('history');
            }}
            onExit={() => {
              setActiveView('workspace');
              void Promise.all([refreshRepos(), refreshNotes()]);
            }}
          />
        ) : activeView === 'history' ? (
          <ReleaseHistory
            runs={releaseRuns}
            editorTheme={editorTheme}
            onDeleteRun={handleDeleteReleaseRun}
            onOpenReleaseMode={() => setActiveView('release')}
          />
        ) : (
          <>
            <NoteList
              notes={notes}
              repos={repos}
              selectedRepo={selectedRepo}
              selectedNoteId={selectedNoteId}
              statusFilter={statusFilter}
              kindFilter={kindFilter}
              searchQuery={searchQuery}
              loading={loading}
              onSelectNote={setSelectedNoteId}
              onSearchChange={setSearchQuery}
              onKindFilterChange={setKindFilter}
              onStatusFilterChange={setStatusFilter}
              onReorderPhase={handleReorderPhase}
              onOpenQuickCapture={() => setQuickCaptureOpen(true)}
              onOpenNewRepo={() => {
                setEditingRepo(null);
                setRepoModalOpen(true);
              }}
              onSeedDemo={() => void handleSeedDemo()}
              seedingDemo={seedingDemo}
            />

            <NoteDetail
              note={selectedNote}
              repos={repos}
              targetDbSuggestions={targetDbSuggestions}
              editorTheme={editorTheme}
              onToggleEditorTheme={() =>
                setEditorTheme((t) =>
                  t === 'vscode-dark-plus' ? 'vscode-light-plus' : 'vscode-dark-plus'
                )
              }
              onSave={handleSaveNote}
              onStatusChange={handleStatusChange}
              onDuplicate={handleDuplicateNote}
              onDelete={handleDeleteNote}
              onOpenQuickCapture={() => setQuickCaptureOpen(true)}
            />
          </>
        )}
      </div>

      <QuickCaptureModal
        open={quickCaptureOpen}
        repos={repos}
        targetDbSuggestions={targetDbSuggestions}
        defaultRepoId={selectedRepoId}
        editorTheme={editorTheme}
        onClose={() => setQuickCaptureOpen(false)}
        onCreate={handleCreateNote}
      />

      <RepoModal
        open={repoModalOpen}
        editingRepo={editingRepo}
        onClose={() => setRepoModalOpen(false)}
        onSave={handleSaveRepo}
        onDelete={handleDeleteRepo}
      />

      <CommandPalette
        open={commandPaletteOpen}
        repos={repos}
        allNotes={allNotesForPalette}
        theme={theme}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectNote={handleJumpToNoteFromPalette}
        onSelectRepo={(repoId) => {
          setSelectedRepoId(repoId);
          setActiveView('workspace');
        }}
        onOpenNewNote={() => {
          if (repos.length > 0) setQuickCaptureOpen(true);
        }}
        onOpenNewRepo={() => {
          setEditingRepo(null);
          setRepoModalOpen(true);
        }}
        onOpenReleaseMode={() => setActiveView('release')}
        onOpenHistory={() => {
          void refreshReleaseRuns();
          setActiveView('history');
        }}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenBackup={() => setBackupModalOpen(true)}
      />

      <BackupModal
        open={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        onImported={async () => {
          await Promise.all([
            refreshRepos(),
            refreshNotes(),
            refreshTargetDbs(),
            refreshReleaseRuns(),
          ]);
        }}
      />

      <StatusConfirmModal
        pendingAction={
          pendingStatusConfirm
            ? { note: pendingStatusConfirm.note, nextStatus: pendingStatusConfirm.nextStatus }
            : null
        }
        busy={confirmingStatus}
        onCancel={handleCancelStatusModal}
        onConfirm={() => void handleConfirmStatusModal()}
      />
    </div>
  );
}
