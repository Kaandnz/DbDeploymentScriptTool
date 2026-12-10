import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { CreateRepoPayload, Repository } from '../types';
import { REPO_PALETTE } from '../utils/format';

interface RepoModalProps {
  open: boolean;
  editingRepo: Repository | null;
  onClose: () => void;
  onSave: (payload: CreateRepoPayload, editingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function RepoModal({ open, editingRepo, onClose, onSave, onDelete }: RepoModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(REPO_PALETTE[0]);
  const [repoUrl, setRepoUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingRepo) {
      setName(editingRepo.name);
      setDescription(editingRepo.description);
      setColor(editingRepo.color || REPO_PALETTE[0]);
      setRepoUrl(editingRepo.repoUrl);
    } else {
      setName('');
      setDescription('');
      setColor(REPO_PALETTE[Math.floor(Math.random() * REPO_PALETTE.length)]);
      setRepoUrl('');
    }
    setConfirmDelete(false);
    setError(null);
  }, [open, editingRepo]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Repo adı zorunludur.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSave(
        {
          name: name.trim(),
          description: description.trim(),
          color,
          repoUrl: repoUrl.trim(),
        },
        editingRepo?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Repo kaydedilemedi.');
    } finally {
      setSubmitting(false);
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
        aria-labelledby="repo-modal-title"
        className="w-full max-w-[440px] overflow-hidden rounded-[8px]"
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
            id="repo-modal-title"
            className="text-[14.5px] font-semibold"
            style={{ color: 'var(--ink-primary)' }}
          >
            {editingRepo ? 'Repoyu Düzenle' : 'Yeni Repo Ekle'}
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

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="space-y-3.5 px-5 py-4">
            <label className="block space-y-1">
              <span className="text-[11.5px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                Repo / Servis Adı
              </span>
              <input
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Örn. odeme-api, siparis-servisi"
                className="w-full rounded-[5px] px-3 py-1.5 text-[13px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11.5px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                Kısa Açıklama (opsiyonel)
              </span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Örn. Sanal POS ve taksit servisi (.NET)"
                className="w-full rounded-[5px] px-3 py-1.5 text-[12.5px]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-hairline)',
                }}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11.5px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                Repo URL (opsiyonel)
              </span>
              <input
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/..."
                className="w-full rounded-[5px] px-3 py-1.5 text-[12.5px]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-hairline)',
                }}
              />
            </label>

            <div className="space-y-1.5">
              <span className="block text-[11.5px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                Etiket Rengi
              </span>
              <div className="flex items-center gap-2">
                {REPO_PALETTE.map((swatch) => {
                  const active = color.toLowerCase() === swatch.toLowerCase();
                  return (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      aria-label={`Renk ${swatch}`}
                      className="h-6 w-6 rounded-[4px] transition-transform"
                      style={{
                        backgroundColor: swatch,
                        outline: active ? '2px solid var(--ink-primary)' : 'none',
                        outlineOffset: '2px',
                      }}
                    />
                  );
                })}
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
            <div>
              {editingRepo && onDelete && (
                confirmDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await onDelete(editingRepo.id);
                        onClose();
                      }}
                      className="rounded-[5px] px-2.5 py-1 text-[11.5px] font-semibold"
                      style={{ backgroundColor: 'var(--status-danger)', color: '#FFFFFF' }}
                    >
                      Notlarıyla Sil
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-[11.5px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      İptal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex items-center gap-1 text-[12px] font-medium"
                    style={{ color: 'var(--status-danger)' }}
                  >
                    <Trash2 size={13} />
                    <span>Repoyu Sil</span>
                  </button>
                )
              )}
            </div>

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
                {submitting ? 'Kaydediliyor...' : editingRepo ? 'Güncelle' : 'Repo Ekle'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
