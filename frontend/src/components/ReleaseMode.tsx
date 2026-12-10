import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkCheck,
  Check,
  CheckCheck,
  Copy,
  Database,
  ExternalLink,
  FileText,
  GitCompareArrows,
  History,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  CreateReleaseRunPayload,
  NotePhase,
  NoteStatus,
  ReleaseNote,
  Repository,
} from '../types';
import {
  KIND_META,
  LANGUAGE_META,
  PHASE_META,
  buildReleaseMarkdown,
  copyToClipboard,
  formatFullDate,
} from '../utils/format';
import { CodeBlockEditor, type CodeEditorTheme } from './CodeBlockEditor';
import { DiffCodeEditor } from './DiffCodeEditor';

interface ReleaseModeProps {
  repos: Repository[];
  editorTheme: CodeEditorTheme;
  onStatusChange: (note: ReleaseNote, status: NoteStatus) => Promise<boolean>;
  onSaveReleaseRun: (payload: CreateReleaseRunPayload) => Promise<void>;
  onOpenHistory: () => void;
  onExit: () => void;
}

const PHASES: NotePhase[] = ['pre', 'during', 'post'];

export function ReleaseMode({
  repos,
  editorTheme,
  onStatusChange,
  onSaveReleaseRun,
  onOpenHistory,
  onExit,
}: ReleaseModeProps) {
  const defaultSelectedIds = useMemo(
    () =>
      repos
        .filter((r) => r.pendingCount + r.stageOkCount > 0)
        .map((r) => r.id),
    [repos]
  );

  const [selectedRepoIds, setSelectedRepoIds] = useState<string[]>(defaultSelectedIds);
  const [includeStageOk, setIncludeStageOk] = useState(true);
  const [sessionItems, setSessionItems] = useState<ReleaseNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [openRollbackIds, setOpenRollbackIds] = useState<Record<string, boolean>>({});
  const [openDiffIds, setOpenDiffIds] = useState<Record<string, boolean>>({});
  const [expandedView, setExpandedView] = useState<{
    note: ReleaseNote;
    tab: 'script' | 'rollback' | 'diff';
  } | null>(null);

  // Inline report save bar
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportTitle, setReportTitle] = useState(
    () => `${formatFullDate(new Date().toISOString())} Canlı Geçişi`
  );
  const [reportSummary, setReportSummary] = useState('');
  const [savingReport, setSavingReport] = useState(false);
  const [savedReportSuccess, setSavedReportSuccess] = useState(false);

  useEffect(() => {
    setSelectedRepoIds((prev) => (prev.length > 0 ? prev : defaultSelectedIds));
  }, [defaultSelectedIds]);

  useEffect(() => {
    if (!expandedView) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const findWidgetOpen = document.querySelector('.monaco-editor .find-widget.visible');
        if (!findWidgetOpen) {
          e.preventDefault();
          setExpandedView(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expandedView]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (selectedRepoIds.length === 0) {
        setSessionItems([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const items = await api.getReleaseChecklist(selectedRepoIds, includeStageOk);
        if (active) setSessionItems(items);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [selectedRepoIds, includeStageOk]);

  const toggleRepo = (id: string) => {
    setSelectedRepoIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleMarkStatus = async (note: ReleaseNote, nextStatus: NoteStatus) => {
    const confirmed = await onStatusChange(note, nextStatus);
    if (!confirmed) return;
    setSessionItems((prev) =>
      prev.map((item) =>
        item.id === note.id
          ? {
              ...item,
              status: nextStatus,
              liveCompletedAt: nextStatus === 'live_ok' ? new Date().toISOString() : null,
            }
          : item
      )
    );
  };

  const handleCopyScript = async (id: string, content: string) => {
    if (!content.trim()) return;
    const ok = await copyToClipboard(content);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 2200);
    }
  };

  const handleCopyMarkdown = async () => {
    if (sessionItems.length === 0) return;
    const md = buildReleaseMarkdown(sessionItems);
    const ok = await copyToClipboard(md);
    if (ok) {
      setCopiedMarkdown(true);
      window.setTimeout(() => setCopiedMarkdown(false), 2400);
    }
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sessionItems.length === 0) return;
    setSavingReport(true);
    try {
      await onSaveReleaseRun({
        title: reportTitle.trim() || `${formatFullDate(new Date().toISOString())} Canlı Geçişi`,
        summary: reportSummary.trim(),
        items: sessionItems.map((n) => ({
          noteId: n.id,
          repoName: n.repoName,
          repoColor: n.repoColor,
          title: n.title,
          phase: n.phase,
          kind: n.kind,
          targetDb: n.targetDb,
          status: n.status,
          scriptContent: n.scriptContent,
          scriptLanguage: n.scriptLanguage,
          rollbackContent: n.rollbackContent,
          isDestructive: n.isDestructive,
          warningNote: n.warningNote,
          ticketUrl: n.ticketUrl,
          branchName: n.branchName,
        })),
      });
      setSavedReportSuccess(true);
      setShowReportForm(false);
    } finally {
      setSavingReport(false);
    }
  };

  const handleOpenExternal = async (url: string) => {
    try {
      await api.openExternal(url);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const totalCount = sessionItems.length;
  const doneCount = sessionItems.filter((n) => n.status === 'live_ok').length;
  const allDone = totalCount > 0 && doneCount === totalCount;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <main
      className="flex h-full min-w-0 flex-1 flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Focused Release Header */}
      <header
        className="no-select shrink-0 space-y-3 px-6 py-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="flex items-center gap-1 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-secondary)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <ArrowLeft size={13} strokeWidth={1.8} />
              <span>Çalışma Alanı</span>
            </button>
            <h1
              className="text-[16px] font-semibold tracking-[-0.02em]"
              style={{ color: 'var(--ink-primary)' }}
            >
              Canlı Geçiş Kontrol Listesi
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label
              className="flex cursor-pointer items-center gap-1.5 text-[12px]"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <input
                type="checkbox"
                checked={includeStageOk}
                onChange={(e) => setIncludeStageOk(e.target.checked)}
                className="accent-[var(--accent-signal)]"
              />
              <span>Stage OK dahil</span>
            </label>

            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              disabled={sessionItems.length === 0}
              className="flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-medium transition-colors disabled:opacity-40"
              style={{
                backgroundColor: copiedMarkdown ? 'var(--status-live)' : 'var(--bg-canvas)',
                color: copiedMarkdown ? '#FFFFFF' : 'var(--ink-primary)',
                border: copiedMarkdown
                  ? '1px solid transparent'
                  : '1px solid var(--border-hairline)',
              }}
            >
              {copiedMarkdown ? (
                <>
                  <Check size={13} strokeWidth={2.4} />
                  <span>Markdown Kopyalandı</span>
                </>
              ) : (
                <>
                  <FileText size={13} strokeWidth={1.8} />
                  <span>Markdown Kopyala</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setSavedReportSuccess(false);
                setReportTitle(`${formatFullDate(new Date().toISOString())} Canlı Geçişi`);
                setShowReportForm((v) => !v);
              }}
              disabled={sessionItems.length === 0}
              className="flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-semibold transition-colors disabled:opacity-40"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              <BookmarkCheck size={13.5} strokeWidth={1.9} />
              <span>Geçişi Raporla</span>
            </button>
          </div>
        </div>

        {/* Multi-repo selector strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11.5px] font-medium" style={{ color: 'var(--ink-muted)' }}>
              Geçişe dahil repolar:
            </span>
            {repos.map((repo) => {
              const activeCount = repo.pendingCount + repo.stageOkCount;
              const selected = selectedRepoIds.includes(repo.id);
              return (
                <button
                  key={repo.id}
                  type="button"
                  onClick={() => toggleRepo(repo.id)}
                  className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                  style={
                    selected
                      ? {
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-primary-ink)',
                          border: '1px solid transparent',
                        }
                      : {
                          backgroundColor: 'var(--bg-canvas)',
                          color: 'var(--ink-secondary)',
                          border: '1px solid var(--border-hairline)',
                        }
                  }
                >
                  <span
                    className="h-2 w-2 rounded-[2px]"
                    style={{ backgroundColor: repo.color }}
                  />
                  <span>{repo.name}</span>
                  <span className="font-mono-tech text-[11px] opacity-80">{activeCount}</span>
                </button>
              );
            })}
          </div>

          <div className="font-mono-tech flex items-center gap-2.5 text-[12px]">
            <span style={{ color: allDone ? 'var(--status-live)' : 'var(--ink-secondary)' }}>
              {doneCount} / {totalCount} canlıda tamamlandı
            </span>
            <div
              className="h-1.5 w-28 overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--border-hairline)' }}
            >
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: allDone ? 'var(--status-live)' : 'var(--accent-signal)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Inline Release Run Save Form */}
        {showReportForm && (
          <form
            onSubmit={(e) => void handleSaveReport(e)}
            className="flex flex-wrap items-end gap-2.5 rounded-[6px] p-3"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <label className="min-w-[240px] flex-1 space-y-1">
              <span className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                Geçiş Raporu Başlığı
              </span>
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                className="h-[32px] w-full rounded-[5px] px-2.5 text-[12.5px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-hairline)',
                }}
              />
            </label>
            <label className="min-w-[220px] flex-1 space-y-1">
              <span className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                Kısa Not / Özet (opsiyonel)
              </span>
              <input
                type="text"
                value={reportSummary}
                onChange={(e) => setReportSummary(e.target.value)}
                placeholder="Örn. 15 dk sürdü, tüm SP ve joblar doğrulandı"
                className="h-[32px] w-full rounded-[5px] px-2.5 text-[12.5px]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-hairline)',
                }}
              />
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                disabled={savingReport}
                className="h-[32px] rounded-[5px] px-3.5 text-[12px] font-semibold"
                style={{
                  backgroundColor: 'var(--status-live)',
                  color: '#FFFFFF',
                }}
              >
                {savingReport ? 'Kaydediliyor...' : 'Tarihçeye Kaydet'}
              </button>
              <button
                type="button"
                onClick={() => setShowReportForm(false)}
                className="h-[32px] rounded-[5px] px-2.5 text-[12px]"
                style={{
                  color: 'var(--ink-secondary)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                Vazgeç
              </button>
            </div>
          </form>
        )}
      </header>

      {/* Scrollable Unified Phase Spine */}
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-[940px] space-y-6">
          {savedReportSuccess && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] px-4 py-3"
              style={{
                backgroundColor: 'var(--status-live-bg)',
                border: '1px solid var(--status-live-border)',
              }}
            >
              <div className="flex items-center gap-2">
                <BookmarkCheck size={16} style={{ color: 'var(--status-live)' }} />
                <span className="text-[12.5px] font-semibold" style={{ color: 'var(--status-live)' }}>
                  Geçiş raporu tarihçeye kaydedildi ({doneCount}/{totalCount} adım).
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenHistory}
                className="flex items-center gap-1.5 rounded-[5px] px-3 py-1 text-[12px] font-semibold"
                style={{ backgroundColor: 'var(--status-live)', color: '#FFFFFF' }}
              >
                <History size={13} />
                <span>Geçiş Geçmişini Aç</span>
              </button>
            </div>
          )}

          {allDone && !savedReportSuccess && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] px-4 py-3"
              style={{
                backgroundColor: 'var(--status-live-bg)',
                border: '1px solid var(--status-live-border)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <CheckCheck size={17} strokeWidth={2} style={{ color: 'var(--status-live)' }} />
                <div>
                  <p className="text-[13px] font-semibold" style={{ color: 'var(--status-live)' }}>
                    Tüm geçiş adımları canlıda tamamlandı
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--ink-secondary)' }}>
                    Bu geçişi tek tıkla Geçiş Geçmişi'ne raporlayabilir veya Markdown kopyalayabilirsin.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowReportForm(true)}
                  className="flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-semibold"
                  style={{
                    backgroundColor: 'var(--status-live)',
                    color: '#FFFFFF',
                  }}
                >
                  <BookmarkCheck size={13.5} />
                  <span>Geçişi Raporla</span>
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="rounded-[5px] px-3 py-1.5 text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  Çalışma Alanına Dön
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-[6px]"
                  style={{ backgroundColor: 'var(--bg-canvas-hover)' }}
                />
              ))}
            </div>
          ) : selectedRepoIds.length === 0 ? (
            <div
              className="rounded-[6px] px-6 py-10 text-center"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <p className="text-[13.5px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Geçiş listesi oluşturmak için yukarıdan en az bir repo seç
              </p>
              <p className="mt-1 text-[12.5px]" style={{ color: 'var(--ink-muted)' }}>
                Seçtiğin repolardaki tüm bekleyen adımlar Deploy Öncesi → Sırası → Sonrası sırasıyla birleşir.
              </p>
            </div>
          ) : sessionItems.length === 0 ? (
            <div
              className="rounded-[6px] px-6 py-10 text-center"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <p className="text-[13.5px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Seçili repolarda bekleyen manuel geçiş adımı yok
              </p>
              <p className="mt-1 text-[12.5px]" style={{ color: 'var(--ink-muted)' }}>
                Gönül rahatlığıyla canlıya çıkabilirsin.
              </p>
            </div>
          ) : (
            PHASES.map((phase) => {
              const group = sessionItems.filter((n) => n.phase === phase);
              if (group.length === 0) return null;
              const phaseDone = group.filter((n) => n.status === 'live_ok').length;
              const meta = PHASE_META[phase];

              return (
                <section key={phase} className="space-y-3">
                  <div className="no-select flex items-center justify-between">
                    <div className="flex items-center gap-2.5" title={meta.hint}>
                      <span
                        className="font-mono-tech rounded-[4px] px-2 py-0.5 text-[11px] font-semibold tracking-[0.05em]"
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
                      <h2
                        className="text-[13.5px] font-semibold"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        {meta.label}
                      </h2>
                    </div>

                    <span
                      className="font-mono-tech text-[11.5px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {phaseDone}/{group.length} tamamlandı
                    </span>
                  </div>

                  {/* Spine Track */}
                  <div className="relative space-y-3 pl-7">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-3 bottom-3 left-[10px] w-[1px]"
                      style={{ backgroundColor: 'var(--spine-line)' }}
                    />

                    {group.map((note, idx) => {
                      const isDone = note.status === 'live_ok';
                      const isStage = note.status === 'stage_ok';
                      const hasRollback = note.rollbackContent.trim().length > 0;
                      const showRollback = !!openRollbackIds[note.id];
                      const showDiff = !!openDiffIds[note.id];
                      const kindMeta = KIND_META[note.kind] ?? KIND_META.sql;

                      return (
                        <article
                          key={note.id}
                          className="relative rounded-[6px] transition-opacity"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            border: `1px solid ${
                              isDone
                                ? 'var(--status-live-border)'
                                : note.isDestructive
                                  ? 'var(--status-danger-border)'
                                  : 'var(--border-hairline)'
                            }`,
                            opacity: isDone ? 0.72 : 1,
                          }}
                        >
                          {/* Spine Node */}
                          <span
                            className="font-mono-tech absolute top-4 -left-[27px] flex h-[20px] w-[20px] items-center justify-center rounded-full text-[10px] font-semibold"
                            style={
                              isDone
                                ? {
                                    backgroundColor: 'var(--status-live)',
                                    color: '#FFFFFF',
                                  }
                                : isStage
                                  ? {
                                      backgroundColor: 'var(--status-stage-bg)',
                                      color: 'var(--status-stage)',
                                      border: '1.5px solid var(--status-stage)',
                                    }
                                  : {
                                      backgroundColor: 'var(--bg-surface)',
                                      color: 'var(--status-pending)',
                                      border: '1.5px solid var(--status-pending)',
                                    }
                            }
                          >
                            {isDone ? <Check size={11} strokeWidth={3} /> : idx + 1}
                          </span>

                          {/* Step Body */}
                          <div className="space-y-3 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold">
                                    <span
                                      className="h-2 w-2 rounded-[2px]"
                                      style={{ backgroundColor: note.repoColor }}
                                    />
                                    <span style={{ color: 'var(--ink-primary)' }}>
                                      {note.repoName}
                                    </span>
                                  </span>

                                  <span
                                    className="font-mono-tech rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium"
                                    style={{
                                      backgroundColor: 'var(--bg-canvas)',
                                      color: 'var(--ink-secondary)',
                                      border: '1px solid var(--border-hairline)',
                                    }}
                                  >
                                    {kindMeta.code}
                                  </span>

                                  {note.targetDb && (
                                    <span
                                      className="font-mono-tech inline-flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[10.5px] font-medium"
                                      style={{
                                        backgroundColor: 'var(--status-stage-bg)',
                                        color: 'var(--status-stage)',
                                        border: '1px solid var(--status-stage-border)',
                                      }}
                                    >
                                      <Database size={10} />
                                      <span>{note.targetDb}</span>
                                    </span>
                                  )}

                                  {note.branchName && (
                                    <span
                                      className="font-mono-tech text-[11px]"
                                      style={{ color: 'var(--ink-muted)' }}
                                    >
                                      {note.branchName}
                                    </span>
                                  )}

                                  {note.ticketUrl && (
                                    <button
                                      type="button"
                                      onClick={() => void handleOpenExternal(note.ticketUrl)}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium underline-offset-2 hover:underline"
                                      style={{ color: 'var(--status-stage)' }}
                                    >
                                      <span>PR / Ticket</span>
                                      <ExternalLink size={10.5} />
                                    </button>
                                  )}
                                </div>

                                <h3
                                  className={`text-[14px] font-semibold ${isDone ? 'line-through' : ''}`}
                                  style={{ color: 'var(--ink-primary)' }}
                                >
                                  {note.title}
                                </h3>

                                {note.description.trim() && (
                                  <p
                                    className="text-[12.5px] leading-relaxed"
                                    style={{ color: 'var(--ink-secondary)' }}
                                  >
                                    {note.description}
                                  </p>
                                )}
                              </div>

                              <div className="no-select flex shrink-0 items-center gap-1.5">
                                {!isDone && !isStage && (
                                  <button
                                    type="button"
                                    onClick={() => void handleMarkStatus(note, 'stage_ok')}
                                    className="rounded-[5px] px-2.5 py-1.5 text-[12px] font-medium transition-colors"
                                    style={{
                                      backgroundColor: 'var(--status-stage-bg)',
                                      color: 'var(--status-stage)',
                                      border: '1px solid var(--status-stage-border)',
                                    }}
                                  >
                                    Stage OK
                                  </button>
                                )}

                                {isDone ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleMarkStatus(note, 'stage_ok')}
                                    className="flex items-center gap-1 rounded-[5px] px-2.5 py-1.5 text-[12px] font-medium"
                                    style={{
                                      backgroundColor: 'var(--status-live-bg)',
                                      color: 'var(--status-live)',
                                      border: '1px solid var(--status-live-border)',
                                    }}
                                  >
                                    <Check size={13} strokeWidth={2.5} />
                                    <span>Canlı OK · Geri al</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => void handleMarkStatus(note, 'live_ok')}
                                    className="flex items-center gap-1 rounded-[5px] px-3 py-1.5 text-[12px] font-semibold transition-colors"
                                    style={{
                                      backgroundColor: 'var(--status-live)',
                                      color: '#FFFFFF',
                                    }}
                                  >
                                    <Check size={13} strokeWidth={2.5} />
                                    <span>Canlı OK İşaretle</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Destructive vs Operational Caution Banner */}
                            {(note.isDestructive || note.warningNote.trim()) && (
                              <div
                                className="flex items-center gap-2 rounded-[5px] px-3 py-2 text-[12px] font-medium"
                                style={
                                  note.isDestructive
                                    ? {
                                        backgroundColor: 'var(--status-danger-bg)',
                                        color: 'var(--status-danger)',
                                        border: '1px solid var(--status-danger-border)',
                                      }
                                    : {
                                        backgroundColor: 'var(--status-pending-bg)',
                                        color: 'var(--status-pending)',
                                        border: '1px solid var(--status-pending-border)',
                                      }
                                }
                              >
                                <AlertTriangle size={14} strokeWidth={2} className="shrink-0" />
                                <span>
                                  {note.warningNote.trim() ||
                                    'Riskli adım: Çalıştırmadan önce yedek ve etki alanını kontrol et.'}
                                </span>
                              </div>
                            )}

                            {/* Script Display & One-Click Copy + Diff/Rollback toggles */}
                            {note.scriptContent.trim() && (
                              <div className="space-y-1.5">
                                <div className="no-select flex flex-wrap items-center justify-between gap-2">
                                  <span
                                    className="font-mono-tech text-[11px]"
                                    style={{ color: 'var(--ink-muted)' }}
                                  >
                                    {LANGUAGE_META[note.scriptLanguage]}
                                  </span>

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {hasRollback && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setOpenDiffIds((prev) => ({
                                              ...prev,
                                              [note.id]: !prev[note.id],
                                            }))
                                          }
                                          className="flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11.5px] font-medium"
                                          style={
                                            showDiff
                                              ? {
                                                  backgroundColor: 'var(--status-stage-bg)',
                                                  color: 'var(--status-stage)',
                                                  border: '1px solid var(--status-stage-border)',
                                                }
                                              : {
                                                  backgroundColor: 'var(--bg-canvas)',
                                                  color: 'var(--ink-secondary)',
                                                  border: '1px solid var(--border-hairline)',
                                                }
                                          }
                                        >
                                          <GitCompareArrows size={12} />
                                          <span>{showDiff ? 'Diff gizle' : 'Karşılaştır'}</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() =>
                                            setOpenRollbackIds((prev) => ({
                                              ...prev,
                                              [note.id]: !prev[note.id],
                                            }))
                                          }
                                          className="flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11.5px] font-medium"
                                          style={{
                                            backgroundColor: 'var(--bg-canvas)',
                                            color: 'var(--ink-secondary)',
                                            border: '1px solid var(--border-hairline)',
                                          }}
                                        >
                                          <RotateCcw size={11.5} />
                                          <span>
                                            {showRollback
                                              ? 'Yedeği gizle'
                                              : note.kind === 'sp'
                                                ? 'Eski SP yedeği'
                                                : 'Rollback gör'}
                                          </span>
                                        </button>
                                      </>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedView({
                                          note,
                                          tab: showDiff && hasRollback ? 'diff' : 'script',
                                        })
                                      }
                                      title="Tam ekran büyüt"
                                      className="flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11.5px] font-medium"
                                      style={{
                                        backgroundColor: 'var(--bg-canvas)',
                                        color: 'var(--ink-secondary)',
                                        border: '1px solid var(--border-hairline)',
                                      }}
                                    >
                                      <Maximize2 size={11.5} />
                                      <span>Büyüt</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleCopyScript(note.id, note.scriptContent)
                                      }
                                      className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                                      style={
                                        copiedId === note.id
                                          ? {
                                              backgroundColor: 'var(--status-live)',
                                              color: '#FFFFFF',
                                            }
                                          : {
                                              backgroundColor: 'var(--accent-primary)',
                                              color: 'var(--accent-primary-ink)',
                                            }
                                      }
                                    >
                                      {copiedId === note.id ? (
                                        <>
                                          <Check size={12.5} strokeWidth={2.4} />
                                          <span>Kopyalandı</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy size={12.5} strokeWidth={1.8} />
                                          <span>Kopyala</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {showDiff && hasRollback ? (
                                  <DiffCodeEditor
                                    original={note.rollbackContent}
                                    modified={note.scriptContent}
                                    language={note.scriptLanguage}
                                    editorTheme={editorTheme}
                                    originalLabel={note.kind === 'sp' ? 'Eski SP Yedeği' : 'Rollback / Yedek'}
                                    modifiedLabel={note.kind === 'sp' ? 'Yeni SP' : 'Yeni Script'}
                                    height={340}
                                  />
                                ) : (
                                  <CodeBlockEditor
                                    value={note.scriptContent}
                                    language={note.scriptLanguage}
                                    editorTheme={editorTheme}
                                    readOnly
                                    minHeight={68}
                                    maxHeight={260}
                                  />
                                )}
                              </div>
                            )}

                            {/* Expandable Rollback / Old SP Backup Peek */}
                            {showRollback && hasRollback && (
                              <div className="space-y-1.5 pt-1">
                                <div className="no-select flex items-center justify-between">
                                  <span
                                    className="flex items-center gap-1.5 text-[11.5px] font-medium"
                                    style={{ color: 'var(--status-danger)' }}
                                  >
                                    <RotateCcw size={12} />
                                    <span>
                                      {note.kind === 'sp'
                                        ? 'Eski SP Yedeği / Rollback'
                                        : 'Rollback (Geri Alma)'}
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyScript(
                                        `${note.id}-rb`,
                                        note.rollbackContent
                                      )
                                    }
                                    className="flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11.5px] font-medium"
                                    style={{
                                      backgroundColor: 'var(--bg-canvas)',
                                      color: 'var(--ink-secondary)',
                                      border: '1px solid var(--border-hairline)',
                                    }}
                                  >
                                    {copiedId === `${note.id}-rb` ? (
                                      <>
                                        <Check size={11.5} />
                                        <span>Kopyalandı</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy size={11.5} />
                                        <span>Yedeği Kopyala</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                                <CodeBlockEditor
                                  value={note.rollbackContent}
                                  language={note.scriptLanguage}
                                  editorTheme={editorTheme}
                                  readOnly
                                  minHeight={58}
                                  maxHeight={180}
                                />
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>

      {/* Expanded Fullscreen Script & Diff Viewer */}
      {expandedView && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          style={{ backgroundColor: 'var(--overlay-scrim)' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setExpandedView(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Genişletilmiş geçiş scripti ve karşılaştırma"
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
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: expandedView.note.repoColor }}
                />
                <span
                  className="shrink-0 text-[12px] font-medium"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {expandedView.note.repoName}
                </span>
                <span style={{ color: 'var(--border-strong)' }}>/</span>
                <h2
                  className="truncate text-[13.5px] font-semibold"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {expandedView.note.title}
                </h2>
                {expandedView.note.targetDb && (
                  <span
                    className="font-mono-tech inline-flex shrink-0 items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[10.5px] font-medium"
                    style={{
                      backgroundColor: 'var(--status-stage-bg)',
                      color: 'var(--status-stage)',
                      border: '1px solid var(--status-stage-border)',
                    }}
                  >
                    <Database size={10} />
                    <span>{expandedView.note.targetDb}</span>
                  </span>
                )}
              </div>

              {expandedView.note.rollbackContent.trim().length > 0 && (
                <div
                  className="inline-flex shrink-0 items-center rounded-[6px] p-0.5"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {(
                    [
                      {
                        key: 'script',
                        label: expandedView.note.kind === 'sp' ? 'Yeni SP' : 'Script',
                      },
                      {
                        key: 'rollback',
                        label:
                          expandedView.note.kind === 'sp' ? 'Eski SP Yedeği' : 'Rollback / Yedek',
                      },
                      { key: 'diff', label: 'Karşılaştır' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setExpandedView({ note: expandedView.note, tab: t.key })}
                      className="rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                      style={
                        expandedView.tab === t.key
                          ? {
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--ink-primary)',
                              border: '1px solid var(--border-hairline)',
                            }
                          : {
                              color: 'var(--ink-secondary)',
                              border: '1px solid transparent',
                            }
                      }
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const isRb = expandedView.tab === 'rollback';
                    void handleCopyScript(
                      isRb ? `${expandedView.note.id}-rb-exp` : `${expandedView.note.id}-exp`,
                      isRb ? expandedView.note.rollbackContent : expandedView.note.scriptContent
                    );
                  }}
                  className="flex h-[30px] items-center gap-1.5 rounded-[5px] px-3 text-[12px] font-medium"
                  style={
                    copiedId ===
                    (expandedView.tab === 'rollback'
                      ? `${expandedView.note.id}-rb-exp`
                      : `${expandedView.note.id}-exp`)
                      ? { backgroundColor: 'var(--status-live)', color: '#FFFFFF' }
                      : {
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-primary-ink)',
                        }
                  }
                >
                  {copiedId ===
                  (expandedView.tab === 'rollback'
                    ? `${expandedView.note.id}-rb-exp`
                    : `${expandedView.note.id}-exp`) ? (
                    <>
                      <Check size={13} strokeWidth={2.4} />
                      <span>Kopyalandı</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} strokeWidth={1.8} />
                      <span>
                        {expandedView.tab === 'rollback' ? 'Yedeği Kopyala' : 'Scripti Kopyala'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setExpandedView(null)}
                  title="Normal görünüme dön (Esc)"
                  className="flex h-[30px] items-center gap-1.5 rounded-[5px] px-2.5 text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <Minimize2 size={13} strokeWidth={1.9} />
                  <span>Küçült</span>
                  <span
                    className="font-mono-tech hidden text-[10px] sm:inline"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Esc
                  </span>
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 p-3" style={{ backgroundColor: 'var(--bg-canvas)' }}>
              {expandedView.tab === 'diff' && expandedView.note.rollbackContent.trim() ? (
                <DiffCodeEditor
                  original={expandedView.note.rollbackContent}
                  modified={expandedView.note.scriptContent}
                  language={expandedView.note.scriptLanguage}
                  editorTheme={editorTheme}
                  originalLabel={
                    expandedView.note.kind === 'sp' ? 'Eski SP Yedeği' : 'Rollback / Yedek'
                  }
                  modifiedLabel={expandedView.note.kind === 'sp' ? 'Yeni SP' : 'Yeni Script'}
                  fillHeight
                />
              ) : (
                <CodeBlockEditor
                  value={
                    expandedView.tab === 'rollback'
                      ? expandedView.note.rollbackContent
                      : expandedView.note.scriptContent
                  }
                  language={expandedView.note.scriptLanguage}
                  editorTheme={editorTheme}
                  readOnly
                  fillHeight
                />
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
