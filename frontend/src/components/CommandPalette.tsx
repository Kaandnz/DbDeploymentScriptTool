import { useEffect, useMemo, useState } from 'react';
import {
  Database,
  FileCode2,
  FolderGit2,
  History,
  Moon,
  Play,
  Plus,
  Search,
  Sun,
} from 'lucide-react';
import type { ReleaseNote, Repository, ThemeMode } from '../types';
import { PHASE_META, STATUS_META } from '../utils/format';

interface CommandPaletteProps {
  open: boolean;
  repos: Repository[];
  allNotes: ReleaseNote[];
  theme: ThemeMode;
  onClose: () => void;
  onSelectNote: (note: ReleaseNote) => void;
  onSelectRepo: (repoId: string) => void;
  onOpenNewNote: () => void;
  onOpenNewRepo: () => void;
  onOpenReleaseMode: () => void;
  onOpenHistory: () => void;
  onToggleTheme: () => void;
  onOpenBackup: () => void;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  meta?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({
  open,
  repos,
  allNotes,
  theme,
  onClose,
  onSelectNote,
  onSelectRepo,
  onOpenNewNote,
  onOpenNewRepo,
  onOpenReleaseMode,
  onOpenHistory,
  onToggleTheme,
  onOpenBackup,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const actions: PaletteItem[] = [
      {
        id: 'act-new-note',
        group: 'Hızlı İşlemler',
        label: 'Yeni Geçiş Notu Ekle',
        meta: '⌘N',
        icon: <Plus size={14} />,
        run: onOpenNewNote,
      },
      {
        id: 'act-release',
        group: 'Hızlı İşlemler',
        label: 'Canlı Geçiş Modunu Başlat',
        meta: '⌘⇧R',
        icon: <Play size={14} />,
        run: onOpenReleaseMode,
      },
      {
        id: 'act-history',
        group: 'Hızlı İşlemler',
        label: 'Geçiş Geçmişini Aç',
        icon: <History size={14} />,
        run: onOpenHistory,
      },
      {
        id: 'act-new-repo',
        group: 'Hızlı İşlemler',
        label: 'Yeni Repo Ekle',
        icon: <FolderGit2 size={14} />,
        run: onOpenNewRepo,
      },
      {
        id: 'act-theme',
        group: 'Hızlı İşlemler',
        label: theme === 'light' ? 'Koyu Temaya Geç' : 'Açık Temaya Geç',
        icon: theme === 'light' ? <Moon size={14} /> : <Sun size={14} />,
        run: onToggleTheme,
      },
      {
        id: 'act-backup',
        group: 'Hızlı İşlemler',
        label: 'Yedek Al / İçe Aktar (JSON)',
        icon: <Database size={14} />,
        run: onOpenBackup,
      },
    ];

    const repoItems: PaletteItem[] = repos.map((repo) => ({
      id: `repo-${repo.id}`,
      group: 'Repolar',
      label: repo.name,
      meta: `${repo.pendingCount + repo.stageOkCount} aktif`,
      icon: (
        <span
          className="h-2.5 w-2.5 rounded-[2px]"
          style={{ backgroundColor: repo.color }}
        />
      ),
      run: () => onSelectRepo(repo.id),
    }));

    const noteItems: PaletteItem[] = allNotes.slice(0, 30).map((note) => ({
      id: `note-${note.id}`,
      group: 'Geçiş Notları',
      label: note.title,
      meta: `${note.repoName} · ${PHASE_META[note.phase].code} · ${STATUS_META[note.status].shortLabel}`,
      icon: <FileCode2 size={14} />,
      run: () => onSelectNote(note),
    }));

    const combined = [...actions, ...repoItems, ...noteItems];
    if (!q) return combined.slice(0, 14);

    return combined
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.meta && item.meta.toLowerCase().includes(q)) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 16);
  }, [
    query,
    repos,
    allNotes,
    theme,
    onOpenNewNote,
    onOpenReleaseMode,
    onOpenHistory,
    onOpenNewRepo,
    onToggleTheme,
    onOpenBackup,
    onSelectRepo,
    onSelectNote,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        const picked = items[activeIndex];
        onClose();
        picked.run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      style={{ backgroundColor: 'var(--overlay-scrim)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Komut paleti"
        className="w-full max-w-[560px] overflow-hidden rounded-[8px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          boxShadow: 'var(--overlay-shadow)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <div
          className="flex items-center gap-2.5 px-4 py-3"
          style={{ borderBottom: '1px solid var(--border-hairline)' }}
        >
          <Search size={15} strokeWidth={1.8} style={{ color: 'var(--ink-muted)' }} />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Not, repo veya komut ara..."
            className="w-full bg-transparent text-[13.5px] outline-none"
            style={{ color: 'var(--ink-primary)' }}
          />
          <span className="font-mono-tech text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            ESC
          </span>
        </div>

        <div className="max-h-[380px] overflow-y-auto py-1.5">
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-[12.5px]" style={{ color: 'var(--ink-muted)' }}>
              Eşleşen sonuç bulunamadı.
            </p>
          ) : (
            items.map((item, idx) => {
              const selected = idx === activeIndex;
              const prevGroup = idx > 0 ? items[idx - 1].group : null;
              const showGroup = item.group !== prevGroup;
              return (
                <div key={item.id}>
                  {showGroup && (
                    <div
                      className="no-select px-4 pt-2 pb-1 text-[10.5px] font-semibold tracking-[0.04em] uppercase"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onClose();
                      item.run();
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-[12.5px] transition-colors"
                    style={{
                      backgroundColor: selected ? 'var(--bg-canvas)' : 'transparent',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex shrink-0 items-center justify-center"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    {item.meta && (
                      <span
                        className="font-mono-tech shrink-0 text-[11px]"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {item.meta}
                      </span>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
