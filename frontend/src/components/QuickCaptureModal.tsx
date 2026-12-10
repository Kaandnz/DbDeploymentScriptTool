import { useEffect, useState } from 'react';
import { AlertTriangle, AlignLeft, Database, FileCode2, RotateCcw, X } from 'lucide-react';
import type {
  NoteKind,
  NotePhase,
  Repository,
  SaveNotePayload,
  ScriptLanguage,
} from '../types';
import { KIND_META, KIND_TEMPLATES, LANGUAGE_META, PHASE_META } from '../utils/format';
import { canFormatLanguage, formatCode } from '../utils/monacoSetup';
import { CodeBlockEditor, type CodeEditorTheme } from './CodeBlockEditor';

interface QuickCaptureModalProps {
  open: boolean;
  repos: Repository[];
  targetDbSuggestions: string[];
  defaultRepoId: string | null;
  editorTheme: CodeEditorTheme;
  onClose: () => void;
  onCreate: (payload: SaveNotePayload) => Promise<void>;
}

export function QuickCaptureModal({
  open,
  repos,
  targetDbSuggestions,
  defaultRepoId,
  editorTheme,
  onClose,
  onCreate,
}: QuickCaptureModalProps) {
  const [repoId, setRepoId] = useState(defaultRepoId ?? repos[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [phase, setPhase] = useState<NotePhase>('post');
  const [kind, setKind] = useState<NoteKind>('sql');
  const [targetDb, setTargetDb] = useState('MSSQL');
  const [scriptLanguage, setScriptLanguage] = useState<ScriptLanguage>('sql');
  const [scriptContent, setScriptContent] = useState('');
  const [rollbackContent, setRollbackContent] = useState('');
  const [showBackupField, setShowBackupField] = useState(false);
  const [description, setDescription] = useState('');
  const [isDestructive, setIsDestructive] = useState(false);
  const [warningNote, setWarningNote] = useState('');
  const [ticketUrl, setTicketUrl] = useState('');
  const [branchName, setBranchName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRepoId(defaultRepoId ?? repos[0]?.id ?? '');
    setTitle('');
    setPhase('post');
    setKind('sql');
    setTargetDb('MSSQL');
    setScriptLanguage('sql');
    setScriptContent('');
    setRollbackContent('');
    setShowBackupField(false);
    setDescription('');
    setIsDestructive(false);
    setWarningNote('');
    setTicketUrl('');
    setBranchName('');
    setError(null);
  }, [open, defaultRepoId, repos]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    repoId,
    title,
    phase,
    kind,
    targetDb,
    scriptLanguage,
    scriptContent,
    rollbackContent,
    description,
    isDestructive,
    warningNote,
    ticketUrl,
    branchName,
  ]);

  const handleKindChange = (nextKind: NoteKind) => {
    setKind(nextKind);
    setScriptLanguage(KIND_META[nextKind].defaultLanguage);
    if (nextKind === 'sp') {
      setShowBackupField(true);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!repoId) {
      setError('Önce bir repo seçmelisin.');
      return;
    }
    if (!title.trim()) {
      setError('Başlık zorunludur.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        repoId,
        title: title.trim(),
        description: description.trim(),
        phase,
        kind,
        status: 'pending',
        targetDb: targetDb.trim() || 'MSSQL',
        scriptContent,
        scriptLanguage,
        rollbackContent,
        isDestructive,
        warningNote: warningNote.trim(),
        ticketUrl: ticketUrl.trim(),
        branchName: branchName.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Not kaydedilemedi.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const tpl = KIND_TEMPLATES[kind];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--overlay-scrim)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-capture-title"
        className="flex max-h-[92vh] w-full max-w-[700px] flex-col overflow-hidden rounded-[8px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          boxShadow: 'var(--overlay-shadow)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <div
          className="no-select flex items-center justify-between px-5 py-3.5"
          style={{ borderBottom: '1px solid var(--border-hairline)' }}
        >
          <h2
            id="quick-capture-title"
            className="text-[14.5px] font-semibold"
            style={{ color: 'var(--ink-primary)' }}
          >
            Yeni Geçiş Notu
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="rounded-[4px] p-1 transition-colors hover:opacity-80"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
            {/* Title */}
            <div>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn. usp_GetOrders SP güncelle / Gece mutabakat SQL Job kur"
                className="w-full rounded-[5px] px-3 py-2 text-[14px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              />
            </div>

            {/* Repo + Phase + Kind + Target DB */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Repo
                </span>
                <select
                  value={repoId}
                  onChange={(e) => setRepoId(e.target.value)}
                  className="h-[32px] w-full rounded-[5px] px-2 text-[12.5px] font-medium"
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
                <span className="text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Aşama
                </span>
                <select
                  value={phase}
                  onChange={(e) => setPhase(e.target.value as NotePhase)}
                  className="h-[32px] w-full rounded-[5px] px-2 text-[12.5px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {(['pre', 'during', 'post'] as NotePhase[]).map((p) => (
                    <option key={p} value={p}>
                      {PHASE_META[p].code} · {PHASE_META[p].shortLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Tür
                </span>
                <select
                  value={kind}
                  onChange={(e) => handleKindChange(e.target.value as NoteKind)}
                  className="h-[32px] w-full rounded-[5px] px-2 text-[12.5px] font-medium"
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

              <label className="block space-y-1">
                <span
                  className="flex items-center gap-1 text-[11px] font-medium"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Database size={10.5} />
                  <span>Hedef DB / Ortam</span>
                </span>
                <input
                  type="text"
                  list="qc-target-db-list"
                  value={targetDb}
                  onChange={(e) => setTargetDb(e.target.value)}
                  placeholder="MSSQL"
                  className="font-mono-tech h-[32px] w-full rounded-[5px] px-2 text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                />
                <datalist id="qc-target-db-list">
                  {targetDbSuggestions.map((db) => (
                    <option key={db} value={db} />
                  ))}
                </datalist>
              </label>
            </div>

            {/* Script editor */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  {kind === 'sp'
                    ? 'Yeni Stored Procedure'
                    : kind === 'sql_job'
                      ? 'SQL Job Scripti'
                      : 'Script / Komut / Adım'}
                </span>
                <div className="flex items-center gap-1.5">
                  {tpl && !scriptContent.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setScriptContent(tpl.script);
                        if (!rollbackContent.trim()) setRollbackContent(tpl.rollback);
                      }}
                      className="flex h-[26px] items-center gap-1 rounded-[4px] px-2 text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--status-stage-bg)',
                        color: 'var(--status-stage)',
                        border: '1px solid var(--status-stage-border)',
                      }}
                    >
                      <FileCode2 size={11.5} />
                      <span>Şablon</span>
                    </button>
                  )}

                  {canFormatLanguage(scriptLanguage) && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = formatCode(scriptContent, scriptLanguage);
                        if (res.error) {
                          setError(res.error);
                        } else {
                          setError(null);
                          setScriptContent(res.formatted);
                        }
                      }}
                      disabled={!scriptContent.trim()}
                      title="Kodu formatla (⌘⇧F)"
                      className="flex h-[26px] items-center gap-1 rounded-[4px] px-2 text-[11px] font-medium disabled:opacity-40"
                      style={{
                        backgroundColor: 'var(--bg-surface-subtle)',
                        color: 'var(--ink-primary)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <AlignLeft size={11.5} />
                      <span>Formatla</span>
                    </button>
                  )}
                  <select
                    value={scriptLanguage}
                    onChange={(e) => setScriptLanguage(e.target.value as ScriptLanguage)}
                    className="font-mono-tech h-[26px] rounded-[4px] px-2 text-[11px]"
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
                </div>
              </div>
              <CodeBlockEditor
                value={scriptContent}
                language={scriptLanguage}
                editorTheme={editorTheme}
                onFormatError={setError}
                onChange={setScriptContent}
                placeholder="Canlıda çalıştıracağın SQL, SP, Job veya komutu yapıştır..."
                minHeight={150}
                maxHeight={220}
              />
            </div>

            {/* Optional Old SP Backup / Rollback toggle & editor */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setShowBackupField((v) => !v)}
                className="flex items-center gap-1.5 text-[11.5px] font-medium"
                style={{ color: 'var(--status-stage)' }}
              >
                <RotateCcw size={12} />
                <span>
                  {showBackupField
                    ? 'Eski yedek / Rollback alanını gizle'
                    : kind === 'sp'
                      ? 'Eski SP yedeği ekle (Karşılaştırma & Rollback için)'
                      : 'Rollback / Eski yedek ekle (opsiyonel)'}
                </span>
              </button>

              {showBackupField && (
                <CodeBlockEditor
                  value={rollbackContent}
                  language={scriptLanguage}
                  editorTheme={editorTheme}
                  onChange={setRollbackContent}
                  placeholder={
                    kind === 'sp'
                      ? 'Canlıdaki mevcut SP kodunu buraya yedekle — kaydedince yan yana Karşılaştır sekmesi açılır...'
                      : 'Geri alma (rollback) scriptini buraya yaz...'
                  }
                  minHeight={110}
                  maxHeight={180}
                />
              )}
            </div>

            {/* Optional Note + Risk toggle */}
            <div className="space-y-2.5">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Kısa açıklama veya ön koşul (opsiyonel)"
                className="w-full rounded-[5px] px-2.5 py-1.5 text-[12.5px]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-hairline)',
                }}
              />

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="url"
                  value={ticketUrl}
                  onChange={(e) => setTicketUrl(e.target.value)}
                  placeholder="PR / Jira linki (opsiyonel)"
                  className="w-full rounded-[5px] px-2.5 py-1.5 text-[12px]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                />
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Branch adı (opsiyonel)"
                  className="font-mono-tech w-full rounded-[5px] px-2.5 py-1.5 text-[12px]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsDestructive((v) => !v)}
                  className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium"
                  style={
                    isDestructive
                      ? {
                          backgroundColor: 'var(--status-danger-bg)',
                          color: 'var(--status-danger)',
                          border: '1px solid var(--status-danger-border)',
                        }
                      : {
                          backgroundColor: 'var(--bg-canvas)',
                          color: 'var(--ink-secondary)',
                          border: '1px solid var(--border-hairline)',
                        }
                  }
                >
                  <AlertTriangle size={12.5} />
                  <span>Riskli / Yedek Gerekli</span>
                </button>

                {isDestructive && (
                  <input
                    type="text"
                    value={warningNote}
                    onChange={(e) => setWarningNote(e.target.value)}
                    placeholder="Uyarı: Önce yedek al, tek kez çalışır..."
                    className="min-w-[240px] flex-1 rounded-[5px] px-2.5 py-1 text-[12px]"
                    style={{
                      backgroundColor: 'var(--status-danger-bg)',
                      color: 'var(--status-danger)',
                      border: '1px solid var(--status-danger-border)',
                    }}
                  />
                )}
              </div>
            </div>

            {error && (
              <p className="text-[12px] font-medium" style={{ color: 'var(--status-danger)' }}>
                {error}
              </p>
            )}
          </div>

          <div
            className="no-select flex items-center justify-between px-5 py-3"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              borderTop: '1px solid var(--border-hairline)',
            }}
          >
            <span className="font-mono-tech text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              ⌘↵ Kaydet · Esc İptal
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-[5px] px-3 py-1.5 text-[12px] font-medium"
                style={{
                  color: 'var(--ink-secondary)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-[5px] px-3.5 py-1.5 text-[12px] font-semibold disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                {submitting ? 'Kaydediliyor...' : 'Geçiş Notunu Kaydet'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
