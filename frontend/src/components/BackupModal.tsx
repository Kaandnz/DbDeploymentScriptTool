import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';
import { api } from '../api/client';
import type { BackupPayload, HealthInfo } from '../types';
import { copyToClipboard } from '../utils/format';

interface BackupModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
}

export function BackupModal({ open, onClose, onImported }: BackupModalProps) {
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    api
      .health()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleExport = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const data = await api.exportBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `gecis-notlari-yedek-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage({
        type: 'ok',
        text: `${data.repositories.length} repo ve ${data.notes.length} not JSON olarak indirildi.`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Yedek dışa aktarılamadı.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!Array.isArray(parsed.repositories) || !Array.isArray(parsed.notes)) {
        throw new Error('Geçerli bir Geçiş Notları yedek dosyası değil.');
      }
      const res = await api.importBackup(parsed, importMode);
      await onImported();
      setMessage({
        type: 'ok',
        text: `${res.importedRepos} repo ve ${res.importedNotes} not içe aktarıldı.`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Yedek dosyası okunamadı.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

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
        aria-labelledby="backup-modal-title"
        className="w-full max-w-[500px] overflow-hidden rounded-[8px]"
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
            id="backup-modal-title"
            className="text-[14.5px] font-semibold"
            style={{ color: 'var(--ink-primary)' }}
          >
            Yerel Veritabanı ve Yedekleme
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="rounded-[4px] p-1 hover:opacity-80"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          {/* SQLite file path */}
          <div className="space-y-1.5">
            <span className="text-[11.5px] font-medium" style={{ color: 'var(--ink-muted)' }}>
              Lokal SQLite Dosyası
            </span>
            <div
              className="flex items-center justify-between gap-2 rounded-[5px] px-3 py-2"
              style={{
                backgroundColor: 'var(--bg-code)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <span
                className="font-mono-tech truncate text-[11.5px]"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {health?.dbPath ?? 'Yükleniyor...'}
              </span>
              {health?.dbPath && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(health.dbPath);
                    if (ok) {
                      setCopiedPath(true);
                      window.setTimeout(() => setCopiedPath(false), 1800);
                    }
                  }}
                  className="shrink-0 rounded p-1"
                  style={{ color: 'var(--ink-muted)' }}
                  title="Yolu kopyala"
                >
                  {copiedPath ? <Check size={13} /> : <Copy size={13} />}
                </button>
              )}
            </div>
            {health && (
              <p className="font-mono-tech text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {health.repoCount} repo · {health.activeNoteCount} aktif not · {health.liveNoteCount}{' '}
                arşiv · {health.releaseRunCount} geçiş raporu
              </p>
            )}
          </div>

          {/* Export */}
          <div
            className="flex items-center justify-between gap-3 rounded-[6px] p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div>
              <p className="text-[12.5px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                JSON Yedek Dışa Aktar
              </p>
              <p className="text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
                Tüm repo ve notları başka bilgisayara taşımak veya yedeklemek için indir.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={busy}
              className="flex shrink-0 items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-medium"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              <Download size={13} />
              <span>İndir</span>
            </button>
          </div>

          {/* Import */}
          <div
            className="space-y-3 rounded-[6px] p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[12.5px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  JSON Yedek İçe Aktar
                </p>
                <p className="text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
                  Daha önce dışa aktardığın yedek dosyasını yükle.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
                className="flex shrink-0 items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <Upload size={13} />
                <span>Dosya Seç</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
            </div>

            <div className="flex items-center gap-4 text-[12px]" style={{ color: 'var(--ink-secondary)' }}>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                />
                <span>Mevcut verilerle birleştir</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                />
                <span>Tüm verilerin üzerine yaz</span>
              </label>
            </div>
          </div>

          {message && (
            <div
              className="rounded-[5px] px-3 py-2 text-[12px] font-medium"
              style={
                message.type === 'ok'
                  ? {
                      backgroundColor: 'var(--status-live-bg)',
                      color: 'var(--status-live)',
                      border: '1px solid var(--status-live-border)',
                    }
                  : {
                      backgroundColor: 'var(--status-danger-bg)',
                      color: 'var(--status-danger)',
                      border: '1px solid var(--status-danger-border)',
                    }
              }
            >
              {message.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
