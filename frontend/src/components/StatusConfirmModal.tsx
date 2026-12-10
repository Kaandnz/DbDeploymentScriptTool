import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Database, ShieldCheck, X } from 'lucide-react';
import type { NoteStatus, ReleaseNote } from '../types';

interface StatusConfirmModalProps {
  pendingAction: {
    note: ReleaseNote;
    nextStatus: NoteStatus;
  } | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function StatusConfirmModal({
  pendingAction,
  busy,
  onCancel,
  onConfirm,
}: StatusConfirmModalProps) {
  useEffect(() => {
    if (!pendingAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter' && !busy) {
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingAction, busy, onCancel, onConfirm]);

  if (!pendingAction) return null;

  const { note, nextStatus } = pendingAction;
  const isLive = nextStatus === 'live_ok';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--overlay-scrim)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="status-confirm-title"
        className="w-full max-w-[460px] overflow-hidden rounded-[8px]"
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
          <div className="flex items-center gap-2">
            {isLive ? (
              <ShieldCheck size={16} strokeWidth={2} style={{ color: 'var(--status-live)' }} />
            ) : (
              <CheckCircle2 size={16} strokeWidth={2} style={{ color: 'var(--status-stage)' }} />
            )}
            <h2
              id="status-confirm-title"
              className="text-[14px] font-semibold"
              style={{ color: 'var(--ink-primary)' }}
            >
              {isLive ? 'Canlı OK olarak işaretlemek istediğine emin misin?' : 'Test / Stage OK onaylıyor musun?'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Kapat"
            className="rounded-[4px] p-1 hover:opacity-80"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <div
            className="space-y-1.5 rounded-[6px] p-3"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold">
                <span
                  className="h-2 w-2 rounded-[2px]"
                  style={{ backgroundColor: note.repoColor }}
                />
                <span style={{ color: 'var(--ink-primary)' }}>{note.repoName}</span>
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
            </div>
            <p className="text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {note.title}
            </p>
          </div>

          <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            {isLive
              ? 'Bu adım canlı ortamda çalıştırılmış sayılacak, zaman damgası kaydedilecek ve Arşiv (Canlı OK) listesine taşınacak.'
              : 'Bu adım Test / Stage ortamında doğrulandı olarak işaretlenecek. Canlı geçiş listesinde görünmeye devam eder.'}
          </p>

          {(note.isDestructive || note.warningNote.trim()) && (
            <div
              className="flex items-start gap-2 rounded-[5px] px-3 py-2 text-[12px] font-medium"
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
              <AlertTriangle size={14} strokeWidth={2} className="mt-0.5 shrink-0" />
              <span>
                {note.warningNote.trim() ||
                  'Bu adım riskli işaretli — çalıştırdığından ve yedeğin alındığından emin ol.'}
              </span>
            </div>
          )}
        </div>

        <div
          className="no-select flex items-center justify-end gap-2 px-5 py-3"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderTop: '1px solid var(--border-hairline)',
          }}
        >
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-[5px] px-3 py-1.5 text-[12px] font-medium"
            style={{
              color: 'var(--ink-secondary)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-[5px] px-3.5 py-1.5 text-[12px] font-semibold disabled:opacity-50"
            style={{
              backgroundColor: isLive ? 'var(--status-live)' : 'var(--status-stage)',
              color: '#FFFFFF',
            }}
          >
            {busy
              ? 'Güncelleniyor...'
              : isLive
                ? 'Evet, Canlı OK İşaretle'
                : 'Evet, Stage OK İşaretle'}
          </button>
        </div>
      </div>
    </div>
  );
}
