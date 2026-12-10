import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  CopyPlus,
  Database,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitCompareArrows,
  Link2,
  Maximize2,
  Minimize2,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  NoteKind,
  NotePhase,
  NoteStatus,
  ReleaseNote,
  Repository,
  SaveNotePayload,
  ScriptLanguage,
} from '../types';
import {
  KIND_META,
  KIND_TEMPLATES,
  LANGUAGE_META,
  PHASE_META,
  STATUS_META,
  copyToClipboard,
  formatShortDate,
} from '../utils/format';
import { CodeBlockEditor, type CodeEditorTheme } from './CodeBlockEditor';
import { DiffCodeEditor } from './DiffCodeEditor';

interface NoteDetailProps {
  note: ReleaseNote | null;
  repos: Repository[];
  targetDbSuggestions: string[];
  editorTheme: CodeEditorTheme;
  onToggleEditorTheme: () => void;
  onSave: (id: string, payload: SaveNotePayload) => Promise<void>;
  onStatusChange: (note: ReleaseNote, status: NoteStatus) => Promise<boolean>;
  onDuplicate: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpenQuickCapture: () => void;
}

interface DraftState {
  repoId: string;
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
}

function toDraft(note: ReleaseNote): DraftState {
  return {
    repoId: note.repoId,
    title: note.title,
    description: note.description,
    phase: note.phase,
    kind: note.kind,
    status: note.status,
    targetDb: note.targetDb || 'MSSQL',
    scriptContent: note.scriptContent,
    scriptLanguage: note.scriptLanguage,
    rollbackContent: note.rollbackContent,
    isDestructive: note.isDestructive,
    warningNote: note.warningNote,
    ticketUrl: note.ticketUrl,
    branchName: note.branchName,
    sortOrder: note.sortOrder,
  };
}

export function NoteDetail({
  note,
  repos,
  targetDbSuggestions,
  editorTheme,
  onToggleEditorTheme,
  onSave,
  onStatusChange,
  onDuplicate,
  onDelete,
  onOpenQuickCapture,
}: NoteDetailProps) {
  const [draft, setDraft] = useState<DraftState | null>(note ? toDraft(note) : null);
  const [activeTab, setActiveTab] = useState<'script' | 'rollback' | 'diff'>('script');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [copiedTab, setCopiedTab] = useState<'script' | 'rollback' | null>(null);
  const [codeExpanded, setCodeExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const noteIdRef = useRef<string | null>(note?.id ?? null);
  const dirtyRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!note) {
      noteIdRef.current = null;
      dirtyRef.current = false;
      setDraft(null);
      setCodeExpanded(false);
      setConfirmDelete(false);
      return;
    }

    if (note.id !== noteIdRef.current) {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      noteIdRef.current = note.id;
      dirtyRef.current = false;
      setDraft(toDraft(note));
      setActiveTab('script');
      setSaveState('idle');
      setCopiedTab(null);
      setCodeExpanded(false);
      setConfirmDelete(false);
    } else if (!dirtyRef.current) {
      setDraft(toDraft(note));
    } else {
      setDraft((prev) =>
        prev
          ? { ...prev, status: note.status, phase: note.phase, sortOrder: note.sortOrder }
          : toDraft(note)
      );
    }
  }, [note]);

  const flushSave = async (targetId: string, payload: DraftState) => {
    if (!payload.title.trim()) {
      setSaveState('error');
      return;
    }
    setSaveState('saving');
    try {
      await onSave(targetId, payload);
      dirtyRef.current = false;
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  };

  const updateField = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
    if (!draft || !note) return;
    const next: DraftState = { ...draft, [key]: value };
    if (key === 'kind') {
      const kindMeta = KIND_META[value as NoteKind];
      if (kindMeta) {
        next.scriptLanguage = kindMeta.defaultLanguage;
      }
    }
    setDraft(next);
    dirtyRef.current = true;
    setSaveState('saving');

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    const id = note.id;
    saveTimerRef.current = window.setTimeout(() => {
      void flushSave(id, next);
    }, 550);
  };

  const applyTemplate = () => {
    if (!draft || !note) return;
    const tpl = KIND_TEMPLATES[draft.kind];
    if (!tpl) return;
    const next: DraftState = {
      ...draft,
      scriptContent: draft.scriptContent.trim() ? draft.scriptContent : tpl.script,
      rollbackContent: draft.rollbackContent.trim() ? draft.rollbackContent : tpl.rollback,
    };
    setDraft(next);
    dirtyRef.current = true;
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    const id = note.id;
    saveTimerRef.current = window.setTimeout(() => {
      void flushSave(id, next);
    }, 250);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && codeExpanded) {
        const findWidgetOpen = document.querySelector('.monaco-editor .find-widget.visible');
        if (!findWidgetOpen) {
          e.preventDefault();
          setCodeExpanded(false);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if (note && draft) {
          e.preventDefault();
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          void flushSave(note.id, draft);
        }
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        if (draft) {
          const tabToCopy = activeTab === 'rollback' ? 'rollback' : 'script';
          const text = tabToCopy === 'script' ? draft.scriptContent : draft.rollbackContent;
          if (text.trim()) {
            e.preventDefault();
            void handleCopy(tabToCopy);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note, draft, activeTab, codeExpanded]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = async (tab: 'script' | 'rollback') => {
    if (!draft) return;
    const content = tab === 'script' ? draft.scriptContent : draft.rollbackContent;
    if (!content.trim()) return;
    const ok = await copyToClipboard(content);
    if (ok) {
      setCopiedTab(tab);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedTab(null), 6500);
    }
  };

  const handleOpenTicket = async () => {
    if (!draft?.ticketUrl.trim()) return;
    try {
      await api.openExternal(draft.ticketUrl.trim());
    } catch {
      window.open(draft.ticketUrl.trim(), '_blank', 'noopener,noreferrer');
    }
  };

  if (!note || !draft) {
    if (repos.length === 0) {
      return (
        <main
          className="flex h-full min-w-0 flex-1 flex-col items-center justify-center px-8"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          <div className="w-full max-w-[420px] space-y-5">
            <div>
              <h2
                className="text-[15px] font-semibold tracking-[-0.015em]"
                style={{ color: 'var(--ink-primary)' }}
              >
                Canlı geçiş akışı üç adımda çalışır
              </h2>
              <p
                className="mt-1 text-[12.5px] leading-relaxed"
                style={{ color: 'var(--ink-muted)' }}
              >
                Tüm veriler yalnızca bu cihazdaki yerel SQLite veritabanında tutulur.
              </p>
            </div>

            <div className="relative space-y-4 pl-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-2 bottom-2 left-[7px] w-[1px]"
                style={{ backgroundColor: 'var(--spine-line)' }}
              />
              {[
                {
                  code: 'PRE',
                  title: 'Çalışırken notunu 5 saniyede düş',
                  desc: 'Repo, hedef DB (MSSQL/PG), SP veya SQL Job scriptini ⌘N ile kaydet.',
                  color: 'var(--status-pending)',
                },
                {
                  code: 'DEPLOY',
                  title: 'Eski yedeği sakla ve Diff ile doğrula',
                  desc: 'Güncellenen SP veya scriptin eski halini sakla, yan yana farkları kontrol et.',
                  color: 'var(--status-stage)',
                },
                {
                  code: 'POST',
                  title: 'Canlı Geçiş Modu ile eksiksiz raporla',
                  desc: 'Canlıya çıkacak repoları seç, sırayla çalıştır ve geçiş raporunu tarihçeye kaydet.',
                  color: 'var(--status-live)',
                },
              ].map((step) => (
                <div key={step.code} className="relative">
                  <span
                    className="absolute top-1.5 -left-[22px] h-[9px] w-[9px] rounded-full"
                    style={{ backgroundColor: step.color }}
                  />
                  <p className="text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    {step.title}
                  </p>
                  <p
                    className="mt-0.5 text-[12px] leading-relaxed"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </main>
      );
    }

    return (
      <main
        className="flex h-full min-w-0 flex-1 flex-col items-center justify-center px-8 text-center"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        <div className="max-w-[340px]">
          <p className="text-[14px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
            Bir geçiş notu seç veya yeni kayıt aç
          </p>
          <p className="mt-1.5 text-[12.5px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
            Sol listeden herhangi bir notu seçtiğinde script, eski yedek, Diff karşılaştırması ve
            durum kontrolleri burada açılır.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={onOpenQuickCapture}
              className="rounded-[5px] px-3 py-1.5 text-[12.5px] font-medium"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              Yeni Geçiş Notu (⌘N)
            </button>
          </div>
        </div>
      </main>
    );
  }

  const nextStatusSuggestion: { status: NoteStatus; label: string } | null =
    draft.status === 'pending'
      ? { status: 'stage_ok', label: 'Stage OK işaretle' }
      : draft.status === 'stage_ok'
        ? { status: 'live_ok', label: 'Canlı OK işaretle' }
        : null;

  const hasRollback = draft.rollbackContent.trim().length > 0;
  const isSp = draft.kind === 'sp';
  const scriptTabLabel = isSp ? 'Yeni SP' : draft.kind === 'sql_job' ? 'SQL Job Script' : 'Script / Adım';
  const backupTabLabel = isSp ? 'Eski SP Yedeği' : 'Rollback / Yedek';
  const showTemplateButton = !!KIND_TEMPLATES[draft.kind] && !draft.scriptContent.trim();
  const copyTargetTab = activeTab === 'rollback' ? 'rollback' : 'script';
  const currentRepo = repos.find((r) => r.id === draft.repoId);

  return (
    <main
      className="flex h-full min-w-0 flex-1 flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-surface)' }}
    >
      {/* Top Lifecycle & Actions Toolbar */}
      <header
        className="no-select flex shrink-0 items-center justify-between gap-3 px-6 py-3"
        style={{ borderBottom: '1px solid var(--border-hairline)' }}
      >
        <div
          className="inline-flex items-center rounded-[6px] p-0.5"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-hairline)',
          }}
          role="group"
          aria-label="Geçiş durumu"
        >
          {(['pending', 'stage_ok', 'live_ok'] as NoteStatus[]).map((st) => {
            const active = draft.status === st;
            const styleForActive =
              st === 'pending'
                ? {
                    backgroundColor: 'var(--status-pending-bg)',
                    color: 'var(--status-pending)',
                    border: '1px solid var(--status-pending-border)',
                  }
                : st === 'stage_ok'
                  ? {
                      backgroundColor: 'var(--status-stage-bg)',
                      color: 'var(--status-stage)',
                      border: '1px solid var(--status-stage-border)',
                    }
                  : {
                      backgroundColor: 'var(--status-live-bg)',
                      color: 'var(--status-live)',
                      border: '1px solid var(--status-live-border)',
                    };

            return (
              <button
                key={st}
                type="button"
                onClick={async () => {
                  if (st === draft.status) return;
                  const confirmed = await onStatusChange(note, st);
                  if (confirmed) {
                    setDraft((prev) => (prev ? { ...prev, status: st } : prev));
                  }
                }}
                className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                style={
                  active
                    ? styleForActive
                    : {
                        backgroundColor: 'transparent',
                        color: 'var(--ink-secondary)',
                        border: '1px solid transparent',
                      }
                }
              >
                {active && st === 'live_ok' && <Check size={12} strokeWidth={2.4} />}
                <span>{STATUS_META[st].label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
            {saveState === 'saving'
              ? 'Kaydediliyor…'
              : saveState === 'saved'
                ? 'Kaydedildi'
                : saveState === 'error'
                  ? 'Başlık boş olamaz'
                  : ''}
          </span>

          <button
            type="button"
            onClick={() => void onDuplicate(note.id)}
            title="Bu notu çoğalt"
            className="flex items-center gap-1 rounded-[5px] px-2 py-1 text-[12px] transition-colors"
            style={{
              color: 'var(--ink-secondary)',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <CopyPlus size={13} strokeWidth={1.7} />
            <span>Çoğalt</span>
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void onDelete(note.id)}
                className="rounded-[5px] px-2.5 py-1 text-[12px] font-medium"
                style={{
                  backgroundColor: 'var(--status-danger)',
                  color: '#FFFFFF',
                }}
              >
                Silmeyi Onayla
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-[5px] px-2 py-1 text-[12px]"
                style={{
                  color: 'var(--ink-secondary)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                Vazgeç
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Notu sil"
              className="flex items-center justify-center rounded-[5px] p-1.5 transition-colors"
              style={{
                color: 'var(--ink-muted)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <Trash2 size={13.5} strokeWidth={1.7} />
            </button>
          )}
        </div>
      </header>

      {/* Scrollable Document Workbench */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-[900px] space-y-4">
          {/* Editable Title */}
          <div>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => updateField('title', e.target.value)}
              placeholder="Geçiş adımı başlığı..."
              aria-label="Geçiş notu başlığı"
              className="w-full bg-transparent text-[18px] font-semibold tracking-[-0.02em] outline-none"
              style={{ color: 'var(--ink-primary)' }}
            />
          </div>

          {/* Structured 2-Row Metadata Grid (wide, clean, single-line controls) */}
          <div
            className="space-y-2.5 rounded-[6px] p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block space-y-1">
                <span className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Repo
                </span>
                <select
                  value={draft.repoId}
                  onChange={(e) => updateField('repoId', e.target.value)}
                  className="h-[34px] w-full truncate rounded-[5px] px-2.5 text-[12.5px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {repos.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span
                  className="block text-[11px] font-medium"
                  style={{ color: 'var(--ink-muted)' }}
                  title="PRE: kod çıkmadan önce · DEPLOY: yayın anında · POST: kod çıktıktan sonra"
                >
                  Çalıştırma Aşaması
                </span>
                <select
                  value={draft.phase}
                  onChange={(e) => updateField('phase', e.target.value as NotePhase)}
                  className="h-[34px] w-full truncate rounded-[5px] px-2.5 text-[12.5px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {(['pre', 'during', 'post'] as NotePhase[]).map((p) => (
                    <option key={p} value={p}>
                      {PHASE_META[p].code} · {PHASE_META[p].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  İş Türü
                </span>
                <select
                  value={draft.kind}
                  onChange={(e) => updateField('kind', e.target.value as NoteKind)}
                  className="h-[34px] w-full truncate rounded-[5px] px-2.5 text-[12.5px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {(['sql', 'sp', 'sql_job', 'cli', 'config', 'manual'] as NoteKind[]).map((k) => (
                    <option key={k} value={k}>
                      {KIND_META[k].label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* Target DB / Environment Tag */}
              <label className="block space-y-1 sm:col-span-2">
                <span
                  className="flex items-center gap-1 text-[11px] font-medium"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Database size={11} strokeWidth={1.8} />
                  <span>Hedef Veritabanı / Ortam</span>
                </span>
                <input
                  type="text"
                  list="detail-target-db-list"
                  value={draft.targetDb}
                  onChange={(e) => updateField('targetDb', e.target.value)}
                  placeholder="MSSQL, MSSQL-Core, PG-Billing, Redis-Prod..."
                  className="font-mono-tech h-[34px] w-full rounded-[5px] px-2.5 text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                />
                <datalist id="detail-target-db-list">
                  {targetDbSuggestions.map((db) => (
                    <option key={db} value={db} />
                  ))}
                </datalist>
              </label>

              {/* Risk toggle */}
              <div className="space-y-1">
                <span className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Risk Durumu
                </span>
                <button
                  type="button"
                  onClick={() => updateField('isDestructive', !draft.isDestructive)}
                  className="flex h-[34px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] px-2.5 text-[12px] font-medium transition-colors"
                  style={
                    draft.isDestructive
                      ? {
                          backgroundColor: 'var(--status-danger-bg)',
                          color: 'var(--status-danger)',
                          border: '1px solid var(--status-danger-border)',
                        }
                      : {
                          backgroundColor: 'var(--bg-input)',
                          color: 'var(--ink-secondary)',
                          border: '1px solid var(--border-hairline)',
                        }
                  }
                >
                  <AlertTriangle size={13} strokeWidth={1.9} />
                  <span>{draft.isDestructive ? 'Riskli / Dikkat' : 'Standart'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Destructive vs Operational Caution Banner */}
          {(draft.isDestructive || draft.warningNote.trim().length > 0) && (
            <div
              className="flex items-start gap-2.5 rounded-[6px] px-3.5 py-2.5"
              style={
                draft.isDestructive
                  ? {
                      backgroundColor: 'var(--status-danger-bg)',
                      border: '1px solid var(--status-danger-border)',
                    }
                  : {
                      backgroundColor: 'var(--status-pending-bg)',
                      border: '1px solid var(--status-pending-border)',
                    }
              }
            >
              <AlertTriangle
                size={15}
                strokeWidth={2}
                className="mt-0.5 shrink-0"
                style={{
                  color: draft.isDestructive ? 'var(--status-danger)' : 'var(--status-pending)',
                }}
              />
              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  value={draft.warningNote}
                  onChange={(e) => updateField('warningNote', e.target.value)}
                  placeholder="Uyarı notu ekle (örn. Önce yedek al, idempotent değil, tek kez çalıştır)..."
                  aria-label="Uyarı notu"
                  className="w-full bg-transparent text-[12.5px] font-medium outline-none"
                  style={{
                    color: draft.isDestructive ? 'var(--status-danger)' : 'var(--status-pending)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Context / Description */}
          <div className="space-y-1.5">
            <label
              htmlFor="note-desc"
              className="block text-[11.5px] font-medium"
              style={{ color: 'var(--ink-muted)' }}
            >
              Açıklama ve Ön Koşullar
            </label>
            <textarea
              id="note-desc"
              rows={2}
              value={draft.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Bu script neden gerekiyor, hangi sırada veya hangi ön koşulla çalıştırılmalı?"
              className="w-full resize-y rounded-[6px] px-3 py-2 text-[13px] leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-input)',
                color: 'var(--ink-primary)',
                border: '1px solid var(--border-hairline)',
              }}
            />
          </div>

          {/* Code, Backup & Diff Editor Section */}
          <div className="space-y-2">
            <div className="no-select flex flex-wrap items-center justify-between gap-2">
              {/* 3 Tabs: New Script / Old Backup / Compare Diff */}
              <div
                className="inline-flex items-center rounded-[6px] p-0.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('script')}
                  className="rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                  style={
                    activeTab === 'script'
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
                  {scriptTabLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('rollback')}
                  className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                  style={
                    activeTab === 'rollback'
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
                  <RotateCcw size={12} strokeWidth={1.8} />
                  <span>{backupTabLabel}</span>
                  {hasRollback && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent-signal)' }}
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('diff')}
                  className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                  style={
                    activeTab === 'diff'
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
                  <GitCompareArrows size={12.5} strokeWidth={1.8} />
                  <span>Karşılaştır</span>
                </button>
              </div>

              {/* Right Code Toolbar */}
              <div className="flex flex-wrap items-center gap-1.5">
                {copiedTab === 'script' && nextStatusSuggestion && (
                  <button
                    type="button"
                    onClick={async () => {
                      const confirmed = await onStatusChange(note, nextStatusSuggestion.status);
                      if (confirmed) {
                        setDraft((prev) =>
                          prev ? { ...prev, status: nextStatusSuggestion.status } : prev
                        );
                        setCopiedTab(null);
                      }
                    }}
                    className="flex h-[30px] items-center gap-1 rounded-[5px] px-2.5 text-[11.5px] font-medium transition-colors"
                    style={{
                      backgroundColor:
                        nextStatusSuggestion.status === 'stage_ok'
                          ? 'var(--status-stage-bg)'
                          : 'var(--status-live-bg)',
                      color:
                        nextStatusSuggestion.status === 'stage_ok'
                          ? 'var(--status-stage)'
                          : 'var(--status-live)',
                      border: `1px solid ${
                        nextStatusSuggestion.status === 'stage_ok'
                          ? 'var(--status-stage-border)'
                          : 'var(--status-live-border)'
                      }`,
                    }}
                  >
                    <span>{nextStatusSuggestion.label}</span>
                    <ArrowRight size={11.5} strokeWidth={2} />
                  </button>
                )}

                {showTemplateButton && (
                  <button
                    type="button"
                    onClick={applyTemplate}
                    className="flex h-[30px] items-center gap-1 rounded-[5px] px-2.5 text-[11.5px] font-medium"
                    style={{
                      backgroundColor: 'var(--status-stage-bg)',
                      color: 'var(--status-stage)',
                      border: '1px solid var(--status-stage-border)',
                    }}
                  >
                    <FileCode2 size={12.5} />
                    <span>Şablon Doldur</span>
                  </button>
                )}

                <select
                  value={draft.scriptLanguage}
                  onChange={(e) => updateField('scriptLanguage', e.target.value as ScriptLanguage)}
                  aria-label="Kod dili"
                  className="font-mono-tech h-[30px] rounded-[5px] px-2 text-[11.5px]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {(Object.keys(LANGUAGE_META) as ScriptLanguage[]).map((lang) => (
                    <option key={lang} value={lang}>
                      {LANGUAGE_META[lang]}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setCodeExpanded(true)}
                  title="Kod ve karşılaştırma alanını tam ekran büyüt"
                  className="flex h-[30px] items-center gap-1.5 rounded-[5px] px-2.5 text-[11.5px] font-medium transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <Maximize2 size={12.5} strokeWidth={1.9} />
                  <span>Büyüt</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleEditorTheme}
                  title={
                    editorTheme === 'vscode-dark-plus'
                      ? 'Kod editörü: VS Code Dark+ (Light+ için tıkla)'
                      : 'Kod editörü: VS Code Light+ (Dark+ için tıkla)'
                  }
                  className="flex h-[30px] w-[30px] items-center justify-center rounded-[5px] transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {editorTheme === 'vscode-dark-plus' ? (
                    <Sun size={13} strokeWidth={1.8} />
                  ) : (
                    <Moon size={13} strokeWidth={1.8} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopy(copyTargetTab)}
                  disabled={
                    !(
                      copyTargetTab === 'script' ? draft.scriptContent : draft.rollbackContent
                    ).trim()
                  }
                  title="Panoya kopyala (⌘⇧C)"
                  className="flex h-[30px] items-center gap-1.5 rounded-[5px] px-3 text-[12px] font-medium transition-colors disabled:opacity-40"
                  style={
                    copiedTab === copyTargetTab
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
                  {copiedTab === copyTargetTab ? (
                    <>
                      <Check size={13} strokeWidth={2.4} />
                      <span>Kopyalandı</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} strokeWidth={1.8} />
                      <span>
                        {copyTargetTab === 'script' ? 'Scripti Kopyala' : 'Yedeği Kopyala'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {codeExpanded ? (
              <div
                className="flex h-[320px] flex-col items-center justify-center rounded-[6px] text-center"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  border: '1px dashed var(--border-strong)',
                }}
              >
                <p className="text-[12.5px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  Kod alanı geniş görünümde açık
                </p>
                <button
                  type="button"
                  onClick={() => setCodeExpanded(false)}
                  className="mt-2.5 flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <Minimize2 size={12.5} />
                  <span>Normal Görünüme Dön</span>
                </button>
              </div>
            ) : activeTab === 'script' ? (
              <CodeBlockEditor
                value={draft.scriptContent}
                language={draft.scriptLanguage}
                editorTheme={editorTheme}
                onChange={(next) => updateField('scriptContent', next)}
                placeholder={
                  isSp
                    ? 'Canlıya alınacak yeni Stored Procedure (CREATE OR ALTER PROCEDURE ...) kodunu yapıştır...'
                    : 'Canlı geçişte çalıştırılacak SQL, SQL Job, CLI komutu veya yapılandırmayı yaz...'
                }
                minHeight={260}
                maxHeight={520}
              />
            ) : activeTab === 'rollback' ? (
              <CodeBlockEditor
                value={draft.rollbackContent}
                language={draft.scriptLanguage}
                editorTheme={editorTheme}
                onChange={(next) => updateField('rollbackContent', next)}
                placeholder={
                  isSp
                    ? 'Canlıdaki ESKİ Stored Procedure yedeğini buraya yapıştır — hem yedek kalır hem Karşılaştır sekmesinde farkları görürsün...'
                    : 'İşlem ters giderse geri alma (rollback) scriptini veya eski yedeği buraya yapıştır...'
                }
                minHeight={260}
                maxHeight={520}
              />
            ) : !hasRollback ? (
              <div
                className="flex flex-col items-center justify-center rounded-[6px] px-6 py-10 text-center"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  border: '1px dashed var(--border-strong)',
                }}
              >
                <GitCompareArrows size={20} strokeWidth={1.7} style={{ color: 'var(--ink-muted)' }} />
                <p className="mt-2.5 text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  Karşılaştırma için önce eski yedeği ekle
                </p>
                <p className="mt-1 max-w-[400px] text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                  Canlıdaki mevcut SP veya scriptin yedeğini "{backupTabLabel}" sekmesine yapıştır;
                  tüm eklenen/silinen satırlar burada yan yana VS Code Diff görünümünde açılır.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('rollback')}
                  className="mt-3.5 rounded-[5px] px-3 py-1.5 text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  {backupTabLabel} Sekmesine Git
                </button>
              </div>
            ) : (
              <DiffCodeEditor
                original={draft.rollbackContent}
                modified={draft.scriptContent}
                language={draft.scriptLanguage}
                editorTheme={editorTheme}
                originalLabel={backupTabLabel}
                modifiedLabel={scriptTabLabel}
                onChangeModified={(next) => updateField('scriptContent', next)}
                height={420}
              />
            )}
          </div>

          {/* PR Link & Branch References */}
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="note-ticket"
                className="flex items-center gap-1.5 text-[11.5px] font-medium"
                style={{ color: 'var(--ink-muted)' }}
              >
                <Link2 size={12} strokeWidth={1.8} />
                <span>PR / Ticket Bağlantısı</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="note-ticket"
                  type="url"
                  value={draft.ticketUrl}
                  onChange={(e) => updateField('ticketUrl', e.target.value)}
                  placeholder="https://github.com/.../pull/123 veya Jira linki"
                  className="min-w-0 flex-1 rounded-[5px] px-2.5 py-1.5 text-[12.5px]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                />
                {draft.ticketUrl.trim() && (
                  <button
                    type="button"
                    onClick={() => void handleOpenTicket()}
                    title="Tarayıcıda aç"
                    className="flex h-[31px] w-[31px] shrink-0 items-center justify-center rounded-[5px]"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      color: 'var(--ink-secondary)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <ExternalLink size={13} strokeWidth={1.8} />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="note-branch"
                className="flex items-center gap-1.5 text-[11.5px] font-medium"
                style={{ color: 'var(--ink-muted)' }}
              >
                <GitBranch size={12} strokeWidth={1.8} />
                <span>Branch</span>
              </label>
              <input
                id="note-branch"
                type="text"
                value={draft.branchName}
                onChange={(e) => updateField('branchName', e.target.value)}
                placeholder="feat/idempotent-pos-retry"
                className="font-mono-tech w-full rounded-[5px] px-2.5 py-1.5 text-[12px]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-hairline)',
                }}
              />
            </div>
          </div>

          {/* Audit Timestamps Footer */}
          <div
            className="font-mono-tech flex flex-wrap items-center gap-x-5 gap-y-1 pt-3 text-[11px]"
            style={{
              borderTop: '1px solid var(--border-hairline)',
              color: 'var(--ink-muted)',
            }}
          >
            <span>Oluşturma: {formatShortDate(note.createdAt)}</span>
            <span>Güncelleme: {formatShortDate(note.updatedAt)}</span>
            {note.stageCompletedAt && (
              <span style={{ color: 'var(--status-stage)' }}>
                Stage OK: {formatShortDate(note.stageCompletedAt)}
              </span>
            )}
            {note.liveCompletedAt && (
              <span style={{ color: 'var(--status-live)' }}>
                Canlı OK: {formatShortDate(note.liveCompletedAt)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Expanded Full-Window Code & Compare Overlay */}
      {codeExpanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          style={{ backgroundColor: 'var(--overlay-scrim)' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCodeExpanded(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Genişletilmiş kod ve karşılaştırma editörü"
            className="flex h-full w-full flex-col overflow-hidden rounded-[8px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              boxShadow: 'var(--overlay-shadow)',
              border: '1px solid var(--border-strong)',
            }}
          >
            {/* Expanded Header */}
            <div
              className="no-select flex shrink-0 flex-wrap items-center justify-between gap-2.5 px-4 py-2.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderBottom: '1px solid var(--border-hairline)',
              }}
            >
              {/* Left: Title + Repo + Target DB */}
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                {currentRepo && (
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: currentRepo.color }}
                    title={currentRepo.name}
                  />
                )}
                <h2
                  className="truncate text-[13.5px] font-semibold"
                  style={{ color: 'var(--ink-primary)' }}
                  title={draft.title}
                >
                  {draft.title || 'Başlıksız Geçiş Notu'}
                </h2>
                {draft.targetDb && (
                  <span
                    className="font-mono-tech inline-flex shrink-0 items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[10.5px] font-medium"
                    style={{
                      backgroundColor: 'var(--status-stage-bg)',
                      color: 'var(--status-stage)',
                      border: '1px solid var(--status-stage-border)',
                    }}
                  >
                    <Database size={10} />
                    <span>{draft.targetDb}</span>
                  </span>
                )}
                {saveState !== 'idle' && (
                  <span
                    className="hidden shrink-0 text-[11px] md:inline"
                    style={{
                      color:
                        saveState === 'error' ? 'var(--status-danger)' : 'var(--ink-muted)',
                    }}
                  >
                    {saveState === 'saving'
                      ? 'Kaydediliyor…'
                      : saveState === 'saved'
                        ? 'Kaydedildi'
                        : 'Başlık boş olamaz'}
                  </span>
                )}
              </div>

              {/* Center: Tabs */}
              <div
                className="inline-flex shrink-0 items-center rounded-[6px] p-0.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('script')}
                  className="rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                  style={
                    activeTab === 'script'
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
                  {scriptTabLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('rollback')}
                  className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                  style={
                    activeTab === 'rollback'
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
                  <RotateCcw size={12} strokeWidth={1.8} />
                  <span>{backupTabLabel}</span>
                  {hasRollback && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent-signal)' }}
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('diff')}
                  className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                  style={
                    activeTab === 'diff'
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
                  <GitCompareArrows size={12.5} strokeWidth={1.8} />
                  <span>Karşılaştır</span>
                </button>
              </div>

              {/* Right Controls */}
              <div className="flex shrink-0 items-center gap-1.5">
                <select
                  value={draft.scriptLanguage}
                  onChange={(e) => updateField('scriptLanguage', e.target.value as ScriptLanguage)}
                  aria-label="Kod dili"
                  className="font-mono-tech h-[30px] rounded-[5px] px-2 text-[11.5px]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {(Object.keys(LANGUAGE_META) as ScriptLanguage[]).map((lang) => (
                    <option key={lang} value={lang}>
                      {LANGUAGE_META[lang]}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={onToggleEditorTheme}
                  title={
                    editorTheme === 'vscode-dark-plus'
                      ? 'Kod editörü: VS Code Dark+ (Light+ için tıkla)'
                      : 'Kod editörü: VS Code Light+ (Dark+ için tıkla)'
                  }
                  className="flex h-[30px] w-[30px] items-center justify-center rounded-[5px] transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {editorTheme === 'vscode-dark-plus' ? (
                    <Sun size={13} strokeWidth={1.8} />
                  ) : (
                    <Moon size={13} strokeWidth={1.8} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopy(copyTargetTab)}
                  disabled={
                    !(
                      copyTargetTab === 'script' ? draft.scriptContent : draft.rollbackContent
                    ).trim()
                  }
                  title="Panoya kopyala (⌘⇧C)"
                  className="flex h-[30px] items-center gap-1.5 rounded-[5px] px-3 text-[12px] font-medium transition-colors disabled:opacity-40"
                  style={
                    copiedTab === copyTargetTab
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
                  {copiedTab === copyTargetTab ? (
                    <>
                      <Check size={13} strokeWidth={2.4} />
                      <span>Kopyalandı</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} strokeWidth={1.8} />
                      <span>
                        {copyTargetTab === 'script' ? 'Scripti Kopyala' : 'Yedeği Kopyala'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setCodeExpanded(false)}
                  title="Normal görünüme dön (Esc)"
                  className="flex h-[30px] items-center gap-1.5 rounded-[5px] px-2.5 text-[12px] font-medium transition-colors"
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

            {/* Expanded Editor / Diff Surface */}
            <div className="min-h-0 flex-1 p-3" style={{ backgroundColor: 'var(--bg-canvas)' }}>
              {activeTab === 'script' ? (
                <CodeBlockEditor
                  value={draft.scriptContent}
                  language={draft.scriptLanguage}
                  editorTheme={editorTheme}
                  onChange={(next) => updateField('scriptContent', next)}
                  placeholder={
                    isSp
                      ? 'Canlıya alınacak yeni Stored Procedure (CREATE OR ALTER PROCEDURE ...) kodunu yapıştır...'
                      : 'Canlı geçişte çalıştırılacak SQL, SQL Job, CLI komutu veya yapılandırmayı yaz...'
                  }
                  fillHeight
                />
              ) : activeTab === 'rollback' ? (
                <CodeBlockEditor
                  value={draft.rollbackContent}
                  language={draft.scriptLanguage}
                  editorTheme={editorTheme}
                  onChange={(next) => updateField('rollbackContent', next)}
                  placeholder={
                    isSp
                      ? 'Canlıdaki ESKİ Stored Procedure yedeğini buraya yapıştır — hem yedek kalır hem Karşılaştır sekmesinde farkları görürsün...'
                      : 'İşlem ters giderse geri alma (rollback) scriptini veya eski yedeği buraya yapıştır...'
                  }
                  fillHeight
                />
              ) : !hasRollback ? (
                <div
                  className="flex h-full flex-col items-center justify-center rounded-[6px] px-6 text-center"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px dashed var(--border-strong)',
                  }}
                >
                  <GitCompareArrows
                    size={22}
                    strokeWidth={1.7}
                    style={{ color: 'var(--ink-muted)' }}
                  />
                  <p
                    className="mt-2.5 text-[13.5px] font-semibold"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    Karşılaştırma için önce eski yedeği ekle
                  </p>
                  <p className="mt-1 max-w-[420px] text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                    Canlıdaki mevcut SP veya scriptin yedeğini "{backupTabLabel}" sekmesine yapıştır;
                    tüm eklenen/silinen satırlar burada yan yana VS Code Diff görünümünde açılır.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rollback')}
                    className="mt-3.5 rounded-[5px] px-3 py-1.5 text-[12px] font-medium"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-ink)',
                    }}
                  >
                    {backupTabLabel} Sekmesine Git
                  </button>
                </div>
              ) : (
                <DiffCodeEditor
                  original={draft.rollbackContent}
                  modified={draft.scriptContent}
                  language={draft.scriptLanguage}
                  editorTheme={editorTheme}
                  originalLabel={backupTabLabel}
                  modifiedLabel={scriptTabLabel}
                  onChangeModified={(next) => updateField('scriptContent', next)}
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
