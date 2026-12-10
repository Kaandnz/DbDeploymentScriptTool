import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  CircleDot,
  Database,
  History,
  Moon,
  Pencil,
  Play,
  Plus,
  Search,
  Sun,
} from 'lucide-react';
import type { ActiveView, Repository, StatusFilter, ThemeMode } from '../types';

interface SidebarProps {
  repos: Repository[];
  releaseRunCount: number;
  selectedRepoId: string | null;
  statusFilter: StatusFilter;
  activeView: ActiveView;
  theme: ThemeMode;
  onSelectRepo: (repoId: string | null) => void;
  onSelectStatusFilter: (status: StatusFilter) => void;
  onOpenReleaseMode: () => void;
  onOpenHistory: () => void;
  onOpenNewRepo: () => void;
  onEditRepo: (repo: Repository) => void;
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
  onOpenBackupModal: () => void;
}

export function Sidebar({
  repos,
  releaseRunCount,
  selectedRepoId,
  statusFilter,
  activeView,
  theme,
  onSelectRepo,
  onSelectStatusFilter,
  onOpenReleaseMode,
  onOpenHistory,
  onOpenNewRepo,
  onEditRepo,
  onToggleTheme,
  onOpenCommandPalette,
  onOpenBackupModal,
}: SidebarProps) {
  const totalPending = repos.reduce((acc, r) => acc + r.pendingCount, 0);
  const totalStageOk = repos.reduce((acc, r) => acc + r.stageOkCount, 0);
  const totalActive = totalPending + totalStageOk;
  const totalLive = repos.reduce((acc, r) => acc + r.liveOkCount, 0);

  const isGlobalFilter = activeView === 'workspace' && selectedRepoId === null;

  return (
    <aside
      className="no-select flex h-full w-[244px] shrink-0 flex-col"
      style={{
        backgroundColor: 'var(--bg-rail)',
        color: 'var(--ink-rail)',
        borderRight: '1px solid var(--border-rail)',
      }}
    >
      {/* Brand header */}
      <div
        className="flex items-center justify-between px-4 py-3.5"
        style={{ borderBottom: '1px solid var(--border-rail)' }}
      >
        <div className="flex items-center gap-2.5">
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <line x1="5" y1="3" x2="5" y2="15" stroke="#828B98" strokeWidth="1.5" />
            <circle cx="5" cy="4.2" r="2.2" fill="#E38B3C" />
            <circle cx="5" cy="9" r="2.2" fill="#6CB0F5" />
            <circle cx="5" cy="13.8" r="2.2" fill="#52C98D" />
            <line x1="9.5" y1="4.2" x2="15.5" y2="4.2" stroke="#EFEDE8" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="9.5" y1="9" x2="14" y2="9" stroke="#B5BCC6" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="9.5" y1="13.8" x2="15.5" y2="13.8" stroke="#828B98" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span className="text-[13.5px] font-semibold tracking-[-0.015em]">Geçiş Notları</span>
        </div>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Hızlı Arama / Komutlar (⌘K)"
          className="font-mono-tech flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11px] transition-colors"
          style={{
            backgroundColor: 'var(--bg-rail-elevated)',
            color: 'var(--ink-rail-muted)',
            border: '1px solid var(--border-rail)',
          }}
        >
          <Search size={11} strokeWidth={1.8} />
          <span>⌘K</span>
        </button>
      </div>

      {/* Primary views */}
      <div className="px-2.5 pt-3 pb-2">
        <nav aria-label="Görünümler" className="space-y-0.5">
          <RailNavRow
            active={isGlobalFilter && statusFilter === 'active'}
            icon={<CircleDot size={14} strokeWidth={1.8} />}
            label="Bekleyen İşler"
            count={totalActive}
            accentCount={totalActive > 0}
            onClick={() => {
              onSelectRepo(null);
              onSelectStatusFilter('active');
            }}
          />
          <RailNavRow
            active={isGlobalFilter && statusFilter === 'stage_ok'}
            icon={<CheckCircle2 size={14} strokeWidth={1.8} />}
            label="Stage Onaylı"
            count={totalStageOk}
            onClick={() => {
              onSelectRepo(null);
              onSelectStatusFilter('stage_ok');
            }}
          />
          <RailNavRow
            active={isGlobalFilter && statusFilter === 'live_ok'}
            icon={<Archive size={14} strokeWidth={1.8} />}
            label="Arşiv (Canlı OK)"
            count={totalLive}
            onClick={() => {
              onSelectRepo(null);
              onSelectStatusFilter('live_ok');
            }}
          />
          <RailNavRow
            active={activeView === 'history'}
            icon={<History size={14} strokeWidth={1.8} />}
            label="Geçiş Geçmişi"
            count={releaseRunCount}
            onClick={onOpenHistory}
          />
        </nav>
      </div>

      {/* Repositories list */}
      <div
        className="flex min-h-0 flex-1 flex-col pt-2"
        style={{ borderTop: '1px solid var(--border-rail)' }}
      >
        <div className="flex items-center justify-between px-4 pb-1.5">
          <span
            className="text-[11px] font-medium tracking-[0.04em] uppercase"
            style={{ color: 'var(--ink-rail-muted)' }}
          >
            Repolar ({repos.length})
          </span>
          <button
            type="button"
            onClick={onOpenNewRepo}
            title="Yeni repo ekle"
            className="flex h-5 w-5 items-center justify-center rounded-[4px] transition-colors hover:bg-white/10"
            style={{ color: 'var(--ink-rail-secondary)' }}
          >
            <Plus size={13} strokeWidth={2} />
          </button>
        </div>

        <div className="rail-scroll flex-1 overflow-y-auto px-2.5 pb-3">
          {repos.length === 0 ? (
            <button
              type="button"
              onClick={onOpenNewRepo}
              className="mt-1 flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-[12px] transition-colors hover:bg-white/5"
              style={{
                color: 'var(--ink-rail-muted)',
                border: '1px dashed var(--border-rail)',
              }}
            >
              <Plus size={13} />
              <span>İlk reponu ekle</span>
            </button>
          ) : (
            <ul className="space-y-0.5">
              {repos.map((repo) => {
                const activeCount = repo.pendingCount + repo.stageOkCount;
                const isSelected = activeView === 'workspace' && selectedRepoId === repo.id;
                return (
                  <li key={repo.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectRepo(repo.id);
                        if (statusFilter === 'live_ok') {
                          onSelectStatusFilter('active');
                        }
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-left transition-colors"
                      style={{
                        backgroundColor: isSelected ? 'var(--bg-rail-active)' : 'transparent',
                        color: isSelected ? 'var(--ink-rail)' : 'var(--ink-rail-secondary)',
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-[2px]"
                          style={{ backgroundColor: repo.color }}
                        />
                        <span className="truncate text-[12.5px] font-medium">{repo.name}</span>
                      </span>

                      <span className="flex shrink-0 items-center gap-1.5">
                        {repo.destructiveActiveCount > 0 && (
                          <span
                            title={`${repo.destructiveActiveCount} riskli adım bekliyor`}
                            style={{ color: '#F07268' }}
                          >
                            <AlertTriangle size={11} strokeWidth={2} />
                          </span>
                        )}
                        <span
                          className="font-mono-tech min-w-[18px] text-right text-[11px] font-medium"
                          style={{
                            color: activeCount > 0 ? '#E89B48' : 'var(--ink-rail-muted)',
                          }}
                        >
                          {activeCount}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditRepo(repo);
                      }}
                      title={`${repo.name} düzenle`}
                      className="absolute top-1/2 right-7 hidden h-5 w-5 -translate-y-1/2 items-center justify-center rounded-[4px] transition-colors group-hover:flex hover:bg-white/10"
                      style={{
                        backgroundColor: isSelected ? 'var(--bg-rail-active)' : 'var(--bg-rail-elevated)',
                        color: 'var(--ink-rail-secondary)',
                      }}
                    >
                      <Pencil size={11} strokeWidth={1.8} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Bottom Launch Release Mode + Utility */}
      <div
        className="space-y-2 p-3"
        style={{ borderTop: '1px solid var(--border-rail)' }}
      >
        <button
          type="button"
          onClick={onOpenReleaseMode}
          className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-[12.5px] font-semibold transition-colors"
          style={{
            backgroundColor:
              activeView === 'release' ? 'var(--accent-signal-hover)' : 'var(--accent-signal)',
            color: '#FFFFFF',
          }}
        >
          <span className="flex items-center gap-2">
            <Play size={13} fill="currentColor" strokeWidth={1.8} />
            <span>Canlı Geçiş Modu</span>
          </span>
          <span
            className="font-mono-tech rounded-[4px] px-1.5 py-0.5 text-[11px]"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.22)' }}
          >
            {totalActive}
          </span>
        </button>

        <div className="flex items-center justify-between pt-0.5">
          <button
            type="button"
            onClick={onOpenBackupModal}
            className="flex items-center gap-1.5 rounded-[5px] px-2 py-1 text-[11.5px] transition-colors hover:bg-white/5"
            style={{ color: 'var(--ink-rail-muted)' }}
          >
            <Database size={12.5} strokeWidth={1.7} />
            <span>Yedek / DB</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç'}
            className="flex items-center gap-1.5 rounded-[5px] px-2 py-1 text-[11.5px] transition-colors hover:bg-white/5"
            style={{ color: 'var(--ink-rail-muted)' }}
          >
            {theme === 'light' ? (
              <>
                <Moon size={12.5} strokeWidth={1.7} />
                <span>Koyu</span>
              </>
            ) : (
              <>
                <Sun size={12.5} strokeWidth={1.7} />
                <span>Açık</span>
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}

interface RailNavRowProps {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  count: number;
  accentCount?: boolean;
  onClick: () => void;
}

function RailNavRow({ active, icon, label, count, accentCount, onClick }: RailNavRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left transition-colors"
      style={{
        backgroundColor: active ? 'var(--bg-rail-active)' : 'transparent',
        color: active ? 'var(--ink-rail)' : 'var(--ink-rail-secondary)',
      }}
    >
      <span className="flex items-center gap-2 text-[12.5px] font-medium">
        <span style={{ color: active ? 'var(--ink-rail)' : 'var(--ink-rail-muted)' }}>{icon}</span>
        <span>{label}</span>
      </span>
      <span
        className="font-mono-tech text-[11px] font-medium"
        style={{
          color: accentCount ? '#E89B48' : 'var(--ink-rail-muted)',
        }}
      >
        {count}
      </span>
    </button>
  );
}
