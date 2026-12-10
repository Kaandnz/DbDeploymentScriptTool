import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  FileText,
  GitCompareArrows,
  History,
  Maximize2,
  Minimize2,
  Trash2,
} from 'lucide-react';
import type { NotePhase, ReleaseRun, ReleaseRunItemSnapshot } from '../types';
import {
  KIND_META,
  PHASE_META,
  buildReleaseRunMarkdown,
  copyToClipboard,
  formatFullDate,
  formatShortDate,
} from '../utils/format';
import { CodeBlockEditor, type CodeEditorTheme } from './CodeBlockEditor';
import { DiffCodeEditor } from './DiffCodeEditor';

interface ReleaseHistoryProps {
  runs: ReleaseRun[];
  editorTheme: CodeEditorTheme;
  onDeleteRun: (id: string) => Promise<void>;
  onOpenReleaseMode: () => void;
}

const PHASES: NotePhase[] = ['pre', 'during', 'post'];

export function ReleaseHistory({
  runs,
  editorTheme,
  onDeleteRun,
  onOpenReleaseMode,
}: ReleaseHistoryProps) {
  const [selectedId, setSelectedId] = useState<string | null>(runs[0]?.id ?? null);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [expandedSnapshot, setExpandedSnapshot] = useState<{
    item: ReleaseRunItemSnapshot;
    tab: 'script' | 'diff';
  } | null>(null);

  useEffect(() => {
    if (!expandedSnapshot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const findWidgetOpen = document.querySelector('.monaco-editor .find-widget.visible');
        if (!findWidgetOpen) {
          e.preventDefault();
          setExpandedSnapshot(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expandedSnapshot]);

  useEffect(() => {
    setSelectedId((cur) => {
      if (cur && runs.some((r) => r.id === cur)) return cur;
      return runs[0]?.id ?? null;
    });
    setConfirmDelete(false);
  }, [runs]);

  const selectedRun = runs.find((r) => r.id === selectedId) ?? null;

  const handleCopyMarkdown = async () => {
    if (!selectedRun) return;
    const ok = await copyToClipboard(buildReleaseRunMarkdown(selectedRun));
    if (ok) {
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 2200);
    }
  };

  const handleCopyCode = async (key: string, text: string) => {
    if (!text.trim()) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((c) => (c === key ? null : c)), 2000);
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-1 overflow-hidden">
      {/* Left History List */}
      <section
        className="flex h-full w-[364px] shrink-0 flex-col"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderRight: '1px solid var(--border-hairline)',
        }}
      >
        <div
          className="no-select flex items-center justify-between px-4 py-3.5"
          style={{ borderBottom: '1px solid var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <h1
              className="text-[14.5px] font-semibold tracking-[-0.015em]"
              style={{ color: 'var(--ink-primary)' }}
            >
              Geçiş Geçmişi
            </h1>
            <span className="font-mono-tech text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
              {runs.length}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {runs.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <History size={22} strokeWidth={1.6} style={{ color: 'var(--ink-muted)' }} />
              <p className="mt-3 text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Henüz kaydedilmiş geçiş raporu yok
              </p>
              <p className="mt-1 text-[12px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                Canlı Geçiş Modu'nda adımları tamamlayıp "Geçişi Raporla" dediğinde burada kalıcı
                tarihçe olarak saklanır.
              </p>
              <button
                type="button"
                onClick={onOpenReleaseMode}
                className="mt-4 rounded-[5px] px-3 py-1.5 text-[12px] font-medium"
                style={{
                  backgroundColor: 'var(--accent-signal)',
                  color: '#FFFFFF',
                }}
              >
                Canlı Geçiş Moduna Git
              </button>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {runs.map((run) => {
                const active = run.id === selectedId;
                const allDone = run.totalCount > 0 && run.completedCount === run.totalCount;
                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(run.id);
                      setConfirmDelete(false);
                    }}
                    className="block w-full px-4 py-3 text-left transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-canvas-active)' : 'transparent',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="text-[13px] leading-snug font-semibold"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        {run.title}
                      </span>
                      <span
                        className="font-mono-tech shrink-0 rounded-[4px] px-1.5 py-0.5 text-[10.5px] font-medium"
                        style={
                          allDone
                            ? {
                                backgroundColor: 'var(--status-live-bg)',
                                color: 'var(--status-live)',
                                border: '1px solid var(--status-live-border)',
                              }
                            : {
                                backgroundColor: 'var(--status-pending-bg)',
                                color: 'var(--status-pending)',
                                border: '1px solid var(--status-pending-border)',
                              }
                        }
                      >
                        {run.completedCount}/{run.totalCount}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {run.repoNames.map((repoName) => (
                        <span
                          key={repoName}
                          className="font-mono-tech rounded-[3px] px-1.5 py-0.5 text-[10.5px]"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--ink-secondary)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          {repoName}
                        </span>
                      ))}
                    </div>

                    <p
                      className="font-mono-tech mt-1.5 text-[11px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {formatShortDate(run.completedAt)} · {run.repoNames.length} repo
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right History Detail */}
      <main
        className="flex h-full min-w-0 flex-1 flex-col overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        {!selectedRun ? (
          <div className="flex h-full items-center justify-center px-8 text-center">
            <p className="text-[13px]" style={{ color: 'var(--ink-muted)' }}>
              İncelemek için soldan bir geçmiş geçiş kaydı seç.
            </p>
          </div>
        ) : (
          <>
            <header
              className="no-select flex shrink-0 flex-wrap items-center justify-between gap-3 px-6 py-4"
              style={{ borderBottom: '1px solid var(--border-hairline)' }}
            >
              <div className="min-w-0">
                <h2
                  className="truncate text-[16px] font-semibold tracking-[-0.02em]"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {selectedRun.title}
                </h2>
                <p
                  className="font-mono-tech mt-0.5 text-[11.5px]"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  {formatFullDate(selectedRun.completedAt)} · {selectedRun.repoNames.length} repo ·{' '}
                  {selectedRun.completedCount}/{selectedRun.totalCount} adım tamamlandı
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyMarkdown()}
                  className="flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-medium transition-colors"
                  style={{
                    backgroundColor: copiedMd ? 'var(--status-live)' : 'var(--bg-canvas)',
                    color: copiedMd ? '#FFFFFF' : 'var(--ink-primary)',
                    border: copiedMd ? '1px solid transparent' : '1px solid var(--border-hairline)',
                  }}
                >
                  {copiedMd ? <Check size={13} strokeWidth={2.4} /> : <FileText size={13} />}
                  <span>{copiedMd ? 'Markdown Kopyalandı' : 'Markdown Kopyala'}</span>
                </button>

                {confirmDelete ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void onDeleteRun(selectedRun.id)}
                      className="rounded-[5px] px-2.5 py-1.5 text-[12px] font-medium"
                      style={{ backgroundColor: 'var(--status-danger)', color: '#FFFFFF' }}
                    >
                      Kaydı Sil
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-[5px] px-2 py-1.5 text-[12px]"
                      style={{
                        color: 'var(--ink-secondary)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      İptal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    title="Geçiş raporunu sil"
                    className="flex items-center justify-center rounded-[5px] p-1.5"
                    style={{
                      color: 'var(--ink-muted)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <Trash2 size={13.5} />
                  </button>
                )}
              </div>
            </header>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              <div className="mx-auto max-w-[880px] space-y-5">
                {selectedRun.summary.trim() && (
                  <div
                    className="rounded-[6px] px-4 py-3 text-[13px]"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      border: '1px solid var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {selectedRun.summary}
                  </div>
                )}

                {PHASES.map((phase) => {
                  const group = selectedRun.items.filter((i) => i.phase === phase);
                  if (group.length === 0) return null;
                  const meta = PHASE_META[phase];
                  return (
                    <section key={phase} className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono-tech rounded-[3px] px-1.5 py-0.5 text-[10.5px] font-semibold"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            color: 'var(--ink-secondary)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          {meta.code}
                        </span>
                        <h3
                          className="text-[13px] font-semibold"
                          style={{ color: 'var(--ink-primary)' }}
                        >
                          {meta.label}
                        </h3>
                      </div>

                      <div className="space-y-2">
                        {group.map((item, idx) => {
                          const key = `${selectedRun.id}-${phase}-${idx}`;
                          const expanded = !!expandedKeys[key];
                          const hasCode = item.scriptContent.trim().length > 0;
                          const kindCode = KIND_META[item.kind]?.code ?? item.kind.toUpperCase();
                          return (
                            <div
                              key={key}
                              className="overflow-hidden rounded-[6px]"
                              style={{
                                backgroundColor: 'var(--bg-surface-subtle)',
                                border: '1px solid var(--border-hairline)',
                              }}
                            >
                              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    hasCode &&
                                    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }))
                                  }
                                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                >
                                  <span style={{ color: 'var(--ink-muted)' }}>
                                    {hasCode ? (
                                      expanded ? (
                                        <ChevronDown size={14} />
                                      ) : (
                                        <ChevronRight size={14} />
                                      )
                                    ) : (
                                      <Check size={13} style={{ color: 'var(--status-live)' }} />
                                    )}
                                  </span>

                                  <div className="min-w-0 flex-1">
                                    <p
                                      className="truncate text-[13px] font-medium"
                                      style={{ color: 'var(--ink-primary)' }}
                                    >
                                      {item.title}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-2">
                                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                                        <span
                                          className="h-2 w-2 rounded-[2px]"
                                          style={{ backgroundColor: item.repoColor || '#34668C' }}
                                        />
                                        <span style={{ color: 'var(--ink-secondary)' }}>
                                          {item.repoName}
                                        </span>
                                      </span>
                                      <span
                                        className="font-mono-tech rounded-[3px] px-1 py-0.5 text-[10px]"
                                        style={{
                                          backgroundColor: 'var(--bg-surface)',
                                          color: 'var(--ink-muted)',
                                          border: '1px solid var(--border-hairline)',
                                        }}
                                      >
                                        {kindCode}
                                      </span>
                                      {item.targetDb && (
                                        <span
                                          className="font-mono-tech inline-flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[10px]"
                                          style={{
                                            backgroundColor: 'var(--status-stage-bg)',
                                            color: 'var(--status-stage)',
                                            border: '1px solid var(--status-stage-border)',
                                          }}
                                        >
                                          <Database size={9.5} />
                                          <span>{item.targetDb}</span>
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </button>

                                <span
                                  className="font-mono-tech shrink-0 rounded-[4px] px-2 py-0.5 text-[10.5px] font-medium"
                                  style={
                                    item.status === 'live_ok'
                                      ? {
                                          backgroundColor: 'var(--status-live-bg)',
                                          color: 'var(--status-live)',
                                          border: '1px solid var(--status-live-border)',
                                        }
                                      : {
                                          backgroundColor: 'var(--status-pending-bg)',
                                          color: 'var(--status-pending)',
                                          border: '1px solid var(--status-pending-border)',
                                        }
                                  }
                                >
                                  {item.status === 'live_ok' ? 'Canlı OK' : 'Atlandı'}
                                </span>
                              </div>

                              {expanded && hasCode && (
                                <div
                                  className="space-y-2 px-3.5 pb-3.5 pt-2"
                                  style={{ borderTop: '1px solid var(--border-hairline)' }}
                                >
                                  <div className="flex items-center justify-between">
                                    <span
                                      className="font-mono-tech text-[11px]"
                                      style={{ color: 'var(--ink-muted)' }}
                                    >
                                      Çalıştırılan Script Snapshot
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {item.rollbackContent.trim().length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedSnapshot({ item, tab: 'diff' })
                                          }
                                          className="flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11px] font-medium"
                                          style={{
                                            backgroundColor: 'var(--status-stage-bg)',
                                            color: 'var(--status-stage)',
                                            border: '1px solid var(--status-stage-border)',
                                          }}
                                        >
                                          <GitCompareArrows size={11} />
                                          <span>Karşılaştır</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedSnapshot({ item, tab: 'script' })
                                        }
                                        className="flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11px] font-medium"
                                        style={{
                                          backgroundColor: 'var(--bg-surface)',
                                          color: 'var(--ink-secondary)',
                                          border: '1px solid var(--border-hairline)',
                                        }}
                                      >
                                        <Maximize2 size={11} />
                                        <span>Büyüt</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyCode(key, item.scriptContent)}
                                        className="flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11px] font-medium"
                                        style={{
                                          backgroundColor: 'var(--bg-surface)',
                                          color: 'var(--ink-primary)',
                                          border: '1px solid var(--border-hairline)',
                                        }}
                                      >
                                        {copiedId === key ? (
                                          <>
                                            <Check size={11} />
                                            <span>Kopyalandı</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy size={11} />
                                            <span>Kopyala</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                  <CodeBlockEditor
                                    value={item.scriptContent}
                                    language={item.scriptLanguage}
                                    editorTheme={editorTheme}
                                    readOnly
                                    minHeight={72}
                                    maxHeight={260}
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </main>

      {expandedSnapshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          style={{ backgroundColor: 'var(--overlay-scrim)' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setExpandedSnapshot(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Geçmiş geçiş scripti"
            className="flex h-full w-full flex-col overflow-hidden rounded-[8px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              boxShadow: 'var(--overlay-shadow)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <div
              className="no-select flex shrink-0 flex-wrap items-center justify-between gap-2.5 px-4 py-2.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderBottom: '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: expandedSnapshot.item.repoColor || '#34668C' }}
                />
                <span className="shrink-0 text-[12px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  {expandedSnapshot.item.repoName}
                </span>
                <span style={{ color: 'var(--border-strong)' }}>/</span>
                <h2 className="truncate text-[13.5px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  {expandedSnapshot.item.title}
                </h2>
              </div>

              {expandedSnapshot.item.rollbackContent.trim().length > 0 && (
                <div
                  className="inline-flex shrink-0 items-center rounded-[6px] p-0.5"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSnapshot({ item: expandedSnapshot.item, tab: 'script' })
                    }
                    className="rounded-[5px] px-2.5 py-1 text-[12px] font-medium"
                    style={
                      expandedSnapshot.tab === 'script'
                        ? {
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--ink-primary)',
                            border: '1px solid var(--border-hairline)',
                          }
                        : { color: 'var(--ink-secondary)', border: '1px solid transparent' }
                    }
                  >
                    Script
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSnapshot({ item: expandedSnapshot.item, tab: 'diff' })
                    }
                    className="rounded-[5px] px-2.5 py-1 text-[12px] font-medium"
                    style={
                      expandedSnapshot.tab === 'diff'
                        ? {
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--ink-primary)',
                            border: '1px solid var(--border-hairline)',
                          }
                        : { color: 'var(--ink-secondary)', border: '1px solid transparent' }
                    }
                  >
                    Karşılaştır
                  </button>
                </div>
              )}

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyCode('exp-snapshot', expandedSnapshot.item.scriptContent)
                  }
                  className="flex h-[30px] items-center gap-1.5 rounded-[5px] px-3 text-[12px] font-medium"
                  style={
                    copiedId === 'exp-snapshot'
                      ? { backgroundColor: 'var(--status-live)', color: '#FFFFFF' }
                      : {
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-primary-ink)',
                        }
                  }
                >
                  {copiedId === 'exp-snapshot' ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedId === 'exp-snapshot' ? 'Kopyalandı' : 'Kopyala'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedSnapshot(null)}
                  className="flex h-[30px] items-center gap-1.5 rounded-[5px] px-2.5 text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <Minimize2 size={13} />
                  <span>Küçült</span>
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 p-3" style={{ backgroundColor: 'var(--bg-canvas)' }}>
              {expandedSnapshot.tab === 'diff' &&
              expandedSnapshot.item.rollbackContent.trim().length > 0 ? (
                <DiffCodeEditor
                  original={expandedSnapshot.item.rollbackContent}
                  modified={expandedSnapshot.item.scriptContent}
                  language={expandedSnapshot.item.scriptLanguage}
                  editorTheme={editorTheme}
                  originalLabel="Eski Yedek / Rollback"
                  modifiedLabel="Çalıştırılan Script"
                  fillHeight
                />
              ) : (
                <CodeBlockEditor
                  value={expandedSnapshot.item.scriptContent}
                  language={expandedSnapshot.item.scriptLanguage}
                  editorTheme={editorTheme}
                  readOnly
                  fillHeight
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
