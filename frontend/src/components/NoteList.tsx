import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Database,
  FolderPlus,
  GripVertical,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { NoteKind, NotePhase, ReleaseNote, Repository, StatusFilter } from '../types';
import { KIND_META, PHASE_META, formatShortDate } from '../utils/format';

interface NoteListProps {
  notes: ReleaseNote[];
  repos: Repository[];
  selectedRepo: Repository | null;
  selectedNoteId: string | null;
  statusFilter: StatusFilter;
  kindFilter: NoteKind | null;
  searchQuery: string;
  loading: boolean;
  onSelectNote: (id: string) => void;
  onSearchChange: (q: string) => void;
  onKindFilterChange: (kind: NoteKind | null) => void;
  onStatusFilterChange: (status: StatusFilter) => void;
  onReorderPhase: (phase: NotePhase, orderedIds: string[]) => Promise<void>;
  onOpenQuickCapture: () => void;
  onOpenNewRepo: () => void;
  onSeedDemo: () => void;
  seedingDemo: boolean;
}

const PHASES_ORDER: NotePhase[] = ['pre', 'during', 'post'];
const KIND_FILTERS: Array<{ value: NoteKind | null; label: string }> = [
  { value: null, label: 'Tümü' },
  { value: 'sql', label: 'SQL' },
  { value: 'sp', label: 'SP' },
  { value: 'sql_job', label: 'JOB' },
  { value: 'cli', label: 'CLI' },
  { value: 'config', label: 'CFG' },
  { value: 'manual', label: 'ADIM' },
];

export function NoteList({
  notes,
  repos,
  selectedRepo,
  selectedNoteId,
  statusFilter,
  kindFilter,
  searchQuery,
  loading,
  onSelectNote,
  onSearchChange,
  onKindFilterChange,
  onStatusFilterChange,
  onReorderPhase,
  onOpenQuickCapture,
  onOpenNewRepo,
  onSeedDemo,
  seedingDemo,
}: NoteListProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [dropPhaseHeader, setDropPhaseHeader] = useState<NotePhase | null>(null);

  const headerTitle = selectedRepo
    ? selectedRepo.name
    : statusFilter === 'live_ok'
      ? 'Arşiv (Canlı OK)'
      : statusFilter === 'stage_ok'
        ? 'Stage Onaylı İşler'
        : 'Bekleyen İşler';

  const isArchiveView = statusFilter === 'live_ok';
  const canDragReorder = !isArchiveView && !searchQuery.trim() && !kindFilter;

  const handleDropOnNote = async (targetPhase: NotePhase, targetNoteId: string) => {
    if (!draggingId || draggingId === targetNoteId) {
      setDraggingId(null);
      setDropTargetId(null);
      setDropPhaseHeader(null);
      return;
    }

    const phaseNotes = notes.filter((n) => n.phase === targetPhase && n.id !== draggingId);
    const targetIdx = phaseNotes.findIndex((n) => n.id === targetNoteId);
    const insertIdx = targetIdx >= 0 ? targetIdx : phaseNotes.length;
    const nextIds = phaseNotes.map((n) => n.id);
    nextIds.splice(insertIdx, 0, draggingId);

    setDraggingId(null);
    setDropTargetId(null);
    setDropPhaseHeader(null);
    await onReorderPhase(targetPhase, nextIds);
  };

  const handleDropOnPhaseHeader = async (targetPhase: NotePhase) => {
    if (!draggingId) return;
    const phaseNotes = notes.filter((n) => n.phase === targetPhase && n.id !== draggingId);
    const nextIds = [draggingId, ...phaseNotes.map((n) => n.id)];

    setDraggingId(null);
    setDropTargetId(null);
    setDropPhaseHeader(null);
    await onReorderPhase(targetPhase, nextIds);
  };

  return (
    <section
      className="flex h-full w-[372px] shrink-0 flex-col"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderRight: '1px solid var(--border-hairline)',
      }}
    >
      {/* Top header */}
      <div
        className="no-select shrink-0 space-y-2.5 px-3.5 pt-3.5 pb-3"
        style={{ borderBottom: '1px solid var(--border-hairline)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {selectedRepo && (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                style={{ backgroundColor: selectedRepo.color }}
              />
            )}
            <h1
              className="truncate text-[14.5px] font-semibold tracking-[-0.015em]"
              style={{ color: 'var(--ink-primary)' }}
            >
              {headerTitle}
            </h1>
            <span
              className="font-mono-tech text-[11.5px]"
              style={{ color: 'var(--ink-muted)' }}
            >
              {notes.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenQuickCapture}
            disabled={repos.length === 0}
            title="Yeni geçiş notu ekle (⌘N)"
            className="flex shrink-0 items-center gap-1 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors disabled:opacity-45"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            <Plus size={13} strokeWidth={2.2} />
            <span>Yeni Not</span>
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search
            size={13}
            strokeWidth={1.8}
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
            style={{ color: 'var(--ink-muted)' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Başlık, SQL, SP, DB veya branch ara..."
            className="w-full rounded-[5px] py-1.5 pr-7 pl-8 text-[12.5px] transition-colors"
            style={{
              backgroundColor: 'var(--bg-input)',
              color: 'var(--ink-primary)',
              border: '1px solid var(--border-hairline)',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Aramayı temizle"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 hover:opacity-80"
              style={{ color: 'var(--ink-muted)' }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Compact kind filter + repo scope toggle */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {KIND_FILTERS.map((item) => {
              const active = kindFilter === item.value;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onKindFilterChange(item.value)}
                  className="font-mono-tech rounded-[4px] px-1.5 py-0.5 text-[10.5px] font-medium transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                    color: active ? 'var(--accent-primary-ink)' : 'var(--ink-secondary)',
                    border: active
                      ? '1px solid transparent'
                      : '1px solid var(--border-hairline)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {selectedRepo && (
            <button
              type="button"
              onClick={() =>
                onStatusFilterChange(statusFilter === 'live_ok' ? 'active' : 'live_ok')
              }
              className="text-[11px] font-medium underline-offset-2 hover:underline"
              style={{ color: 'var(--ink-muted)' }}
            >
              {statusFilter === 'live_ok' ? 'Aktifleri gör' : `Arşiv (${selectedRepo.liveOkCount})`}
            </button>
          )}
        </div>
      </div>

      {/* Phase Spine List */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-14 animate-pulse rounded-[6px]"
                style={{ backgroundColor: 'var(--bg-canvas-hover)' }}
              />
            ))}
          </div>
        ) : repos.length === 0 ? (
          <div className="flex h-full flex-col justify-center px-6 py-8">
            <h2
              className="text-[14px] font-semibold"
              style={{ color: 'var(--ink-primary)' }}
            >
              Çalıştığın repoları ekleyerek başla
            </h2>
            <p
              className="mt-1.5 text-[12.5px] leading-relaxed"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Canlı geçiş sırasında çalıştırman gereken SQL, SP, SQL Job, CLI ve manuel adımları
              repo bazında kaydet; geçiş günü tek listede sırayla ilerle.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={onOpenNewRepo}
                className="flex items-center justify-center gap-1.5 rounded-[6px] px-3 py-2 text-[12.5px] font-medium"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                <FolderPlus size={14} strokeWidth={1.8} />
                <span>İlk Repoyu Ekle</span>
              </button>
              <button
                type="button"
                onClick={onSeedDemo}
                disabled={seedingDemo}
                className="flex items-center justify-center gap-1.5 rounded-[6px] px-3 py-2 text-[12px] font-medium transition-colors"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--ink-secondary)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <Sparkles size={13} strokeWidth={1.8} />
                <span>{seedingDemo ? 'Yükleniyor...' : 'Örnek veriyle incele'}</span>
              </button>
            </div>
          </div>
        ) : notes.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <p className="text-[13px] font-medium" style={{ color: 'var(--ink-primary)' }}>
              {searchQuery || kindFilter
                ? 'Filtreyle eşleşen not yok'
                : isArchiveView
                  ? 'Henüz canlıya geçilmiş not yok'
                  : 'Bekleyen geçiş notu yok'}
            </p>
            <p className="mt-1 text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {searchQuery || kindFilter
                ? 'Arama metnini veya tür filtresini temizleyebilirsin.'
                : 'Yeni bir SQL, SP, Job veya kontrol adımı eklemek için ⌘N kullan.'}
            </p>
            <div className="mt-3.5 flex items-center gap-2">
              {(searchQuery || kindFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    onKindFilterChange(null);
                  }}
                  className="rounded-[5px] px-2.5 py-1.5 text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  Filtreyi temizle
                </button>
              )}
              {!isArchiveView && (
                <button
                  type="button"
                  onClick={onOpenQuickCapture}
                  className="flex items-center gap-1 rounded-[5px] px-2.5 py-1.5 text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  <Plus size={13} />
                  <span>Yeni Not Ekle</span>
                </button>
              )}
            </div>
          </div>
        ) : isArchiveView ? (
          <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
            {notes.map((note) => (
              <NoteRow
                key={note.id}
                note={note}
                selected={note.id === selectedNoteId}
                showRepo={!selectedRepo}
                inSpine={false}
                draggable={false}
                isDragging={false}
                isDropTarget={false}
                onSelect={() => onSelectNote(note.id)}
              />
            ))}
          </div>
        ) : (
          /* Signature Move: Phase Spine (PRE -> DEPLOY -> POST) with Drag & Drop ordering */
          <div className="pb-6">
            {PHASES_ORDER.map((phase) => {
              const group = notes.filter((n) => n.phase === phase);
              if (group.length === 0 && !draggingId) return null;
              const meta = PHASE_META[phase];
              return (
                <div key={phase} className="relative">
                  {/* Phase Section Header (also drop target to move note into empty/top of phase) */}
                  <div
                    title={meta.hint}
                    onDragOver={(e) => {
                      if (!canDragReorder || !draggingId) return;
                      e.preventDefault();
                      setDropPhaseHeader(phase);
                      setDropTargetId(null);
                    }}
                    onDragLeave={() => {
                      if (dropPhaseHeader === phase) setDropPhaseHeader(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleDropOnPhaseHeader(phase);
                    }}
                    className="no-select sticky top-0 z-10 flex items-center justify-between px-3.5 py-2 transition-colors"
                    style={{
                      backgroundColor:
                        dropPhaseHeader === phase
                          ? 'var(--status-pending-bg)'
                          : 'var(--bg-canvas)',
                      borderBottom:
                        dropPhaseHeader === phase
                          ? '2px solid var(--accent-signal)'
                          : '1px solid var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="font-mono-tech rounded-[3px] px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.05em]"
                        style={{
                          backgroundColor:
                            phase === 'pre'
                              ? 'var(--status-pending-bg)'
                              : phase === 'during'
                                ? 'var(--status-stage-bg)'
                                : 'var(--bg-surface)',
                          color:
                            phase === 'pre'
                              ? 'var(--status-pending)'
                              : phase === 'during'
                                ? 'var(--status-stage)'
                                : 'var(--ink-secondary)',
                          border: `1px solid ${
                            phase === 'pre'
                              ? 'var(--status-pending-border)'
                              : phase === 'during'
                                ? 'var(--status-stage-border)'
                                : 'var(--border-hairline)'
                          }`,
                        }}
                      >
                        {meta.code}
                      </span>
                      <span
                        className="text-[11.5px] font-semibold"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <span
                      className="font-mono-tech text-[11px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {group.length}
                    </span>
                  </div>

                  {/* Continuous vertical spine rail */}
                  <div className="relative">
                    {group.length > 0 && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 bottom-0 left-[21px] w-[1px]"
                        style={{ backgroundColor: 'var(--spine-line)' }}
                      />
                    )}
                    {group.map((note) => (
                      <NoteRow
                        key={note.id}
                        note={note}
                        selected={note.id === selectedNoteId}
                        showRepo={!selectedRepo}
                        inSpine
                        draggable={canDragReorder}
                        isDragging={draggingId === note.id}
                        isDropTarget={dropTargetId === note.id}
                        onSelect={() => onSelectNote(note.id)}
                        onDragStart={() => setDraggingId(note.id)}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDropTargetId(null);
                          setDropPhaseHeader(null);
                        }}
                        onDragOver={() => {
                          if (draggingId && draggingId !== note.id) {
                            setDropTargetId(note.id);
                            setDropPhaseHeader(null);
                          }
                        }}
                        onDrop={() => void handleDropOnNote(phase, note.id)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

interface NoteRowProps {
  note: ReleaseNote;
  selected: boolean;
  showRepo: boolean;
  inSpine: boolean;
  draggable: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onSelect: () => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onDragOver?: () => void;
  onDrop?: () => void;
}

function NoteRow({
  note,
  selected,
  showRepo,
  inSpine,
  draggable,
  isDragging,
  isDropTarget,
  onSelect,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: NoteRowProps) {
  const kindMeta = KIND_META[note.kind] ?? KIND_META.sql;
  const hasRollback = note.rollbackContent.trim().length > 0;

  return (
    <div
      draggable={draggable}
      onDragStart={(e) => {
        if (!draggable) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', note.id);
        onDragStart?.();
      }}
      onDragEnd={onDragEnd}
      onDragOver={(e) => {
        if (!draggable) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        onDragOver?.();
      }}
      onDrop={(e) => {
        if (!draggable) return;
        e.preventDefault();
        onDrop?.();
      }}
      className="group relative"
      style={{
        opacity: isDragging ? 0.42 : 1,
        borderTop: isDropTarget ? '2px solid var(--accent-signal)' : 'none',
      }}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-selected={selected}
        className="relative flex w-full items-start gap-2.5 py-2.5 pr-3 pl-3.5 text-left transition-colors"
        style={{
          backgroundColor: selected ? 'var(--bg-canvas-active)' : 'transparent',
          borderBottom: '1px solid var(--border-hairline)',
        }}
      >
        {/* Status Node aligned on the Phase Spine */}
        <span
          className="relative z-[1] mt-0.5 flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full"
          style={{
            backgroundColor: selected ? 'var(--bg-canvas-active)' : 'var(--bg-canvas)',
          }}
          title={
            note.status === 'pending'
              ? 'Bekliyor'
              : note.status === 'stage_ok'
                ? 'Test / Stage OK'
                : 'Canlı OK'
          }
        >
          {note.status === 'pending' && (
            <span
              className="h-[10px] w-[10px] rounded-full"
              style={{
                border: '2px solid var(--status-pending)',
                backgroundColor: inSpine ? 'var(--bg-canvas)' : 'transparent',
              }}
            />
          )}
          {note.status === 'stage_ok' && (
            <span
              className="flex h-[12px] w-[12px] items-center justify-center rounded-full"
              style={{
                border: '1.75px solid var(--status-stage)',
                backgroundColor: 'var(--status-stage-bg)',
              }}
            >
              <span
                className="h-[5px] w-[5px] rounded-full"
                style={{ backgroundColor: 'var(--status-stage)' }}
              />
            </span>
          )}
          {note.status === 'live_ok' && (
            <span
              className="flex h-[13px] w-[13px] items-center justify-center rounded-full"
              style={{
                backgroundColor: 'var(--status-live)',
                color: '#FFFFFF',
              }}
            >
              <Check size={8.5} strokeWidth={3} />
            </span>
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1.5">
            <span
              className="line-clamp-2 text-[12.75px] leading-[1.38] font-medium"
              style={{
                color: note.status === 'live_ok' ? 'var(--ink-secondary)' : 'var(--ink-primary)',
              }}
            >
              {note.title}
            </span>

            {draggable && (
              <span
                title="Sırayı değiştirmek için sürükle"
                className="mt-0.5 shrink-0 cursor-grab opacity-0 transition-opacity group-hover:opacity-60"
                style={{ color: 'var(--ink-muted)' }}
              >
                <GripVertical size={12.5} />
              </span>
            )}
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {showRepo && (
              <span
                className="flex max-w-[125px] items-center gap-1.5 text-[11px] font-medium"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-[1.5px]"
                  style={{ backgroundColor: note.repoColor }}
                />
                <span className="truncate">{note.repoName}</span>
              </span>
            )}

            <span
              className="font-mono-tech rounded-[3px] px-1 py-[1px] text-[10px] font-medium"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                color: 'var(--ink-muted)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {kindMeta.code}
            </span>

            {note.targetDb && (
              <span
                className="font-mono-tech inline-flex max-w-[110px] items-center gap-1 truncate rounded-[3px] px-1.5 py-[1px] text-[10px]"
                style={{
                  backgroundColor: 'var(--status-stage-bg)',
                  color: 'var(--status-stage)',
                  border: '1px solid var(--status-stage-border)',
                }}
                title={`Hedef DB / Ortam: ${note.targetDb}`}
              >
                <Database size={9} className="shrink-0" />
                <span className="truncate">{note.targetDb}</span>
              </span>
            )}

            {note.isDestructive && (
              <span
                className="flex items-center gap-0.5 text-[10.5px] font-medium"
                style={{ color: 'var(--status-danger)' }}
                title={note.warningNote || 'Dikkat gerektiren / riskli adım'}
              >
                <AlertTriangle size={11} strokeWidth={2} />
                <span>Riskli</span>
              </span>
            )}

            {hasRollback && (
              <span
                className="flex items-center gap-0.5 text-[10.5px]"
                style={{ color: 'var(--ink-muted)' }}
                title="Eski yedek / Rollback mevcut"
              >
                <RotateCcw size={10.5} strokeWidth={1.8} />
              </span>
            )}

            {note.status === 'live_ok' && note.liveCompletedAt && (
              <span
                className="font-mono-tech ml-auto text-[10.5px]"
                style={{ color: 'var(--ink-muted)' }}
              >
                {formatShortDate(note.liveCompletedAt)}
              </span>
            )}
          </div>
        </div>
      </button>
    </div>
  );
}
