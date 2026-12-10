import type {
  NoteKind,
  NotePhase,
  NoteStatus,
  ReleaseNote,
  ReleaseRun,
  ScriptLanguage,
} from '../types';

export const PHASE_META: Record<
  NotePhase,
  { code: string; label: string; shortLabel: string; hint: string; order: number }
> = {
  pre: {
    code: 'PRE',
    label: 'Deploy Öncesi',
    shortLabel: 'Öncesi',
    hint: 'Yeni kod canlıya çıkmadan önce çalışmalı',
    order: 1,
  },
  during: {
    code: 'DEPLOY',
    label: 'Deploy Sırası',
    shortLabel: 'Sırası',
    hint: 'Yayın anında yapılan config / env adımları',
    order: 2,
  },
  post: {
    code: 'POST',
    label: 'Deploy Sonrası',
    shortLabel: 'Sonrası',
    hint: 'Yeni kod ayağa kalktıktan sonra çalışacak işler',
    order: 3,
  },
};

export const KIND_META: Record<
  NoteKind,
  { code: string; label: string; defaultLanguage: ScriptLanguage }
> = {
  sql: { code: 'SQL', label: 'SQL Script', defaultLanguage: 'sql' },
  sp: { code: 'SP', label: 'Stored Procedure', defaultLanguage: 'sql' },
  sql_job: { code: 'JOB', label: 'SQL Job', defaultLanguage: 'sql' },
  cli: { code: 'CLI', label: 'Terminal / CLI', defaultLanguage: 'bash' },
  config: { code: 'CFG', label: 'Config / Env', defaultLanguage: 'json' },
  manual: { code: 'ADIM', label: 'Manuel Adım', defaultLanguage: 'text' },
};

export const STATUS_META: Record<NoteStatus, { label: string; shortLabel: string }> = {
  pending: { label: 'Bekliyor', shortLabel: 'Bekliyor' },
  stage_ok: { label: 'Test / Stage OK', shortLabel: 'Stage OK' },
  live_ok: { label: 'Canlı OK', shortLabel: 'Canlı OK' },
};

export const LANGUAGE_META: Record<ScriptLanguage, string> = {
  sql: 'SQL (MSSQL / T-SQL)',
  pgsql: 'SQL (PostgreSQL)',
  bash: 'Bash / Shell',
  powershell: 'PowerShell',
  json: 'JSON / Config',
  yaml: 'YAML / Env',
  text: 'Düz Metin',
};

export const KIND_TEMPLATES: Partial<Record<NoteKind, { script: string; rollback: string }>> = {
  sp: {
    script: `CREATE OR ALTER PROCEDURE dbo.usp_ProsedurAdi
    @ParametreId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP (100) *
    FROM dbo.TabloAdi WITH (NOLOCK)
    WHERE Id = @ParametreId;
END
GO`,
    rollback: `-- Canlıdaki mevcut SP tanımını buraya yedekle (SSMS -> Script Stored Procedure as ALTER)`,
  },
  sql_job: {
    script: `USE msdb;
GO

EXEC dbo.sp_add_job
    @job_name = N'JobAdi_Gunluk',
    @enabled = 1,
    @description = N'Job açıklaması';

EXEC dbo.sp_add_jobstep
    @job_name = N'JobAdi_Gunluk',
    @step_name = N'Step1',
    @subsystem = N'TSQL',
    @database_name = N'VeritabaniAdi',
    @command = N'EXEC dbo.usp_ProsedurAdi;';

EXEC dbo.sp_add_schedule
    @schedule_name = N'Gunluk_0300',
    @freq_type = 4,
    @freq_interval = 1,
    @active_start_time = 030000;

EXEC dbo.sp_attach_schedule
    @job_name = N'JobAdi_Gunluk',
    @schedule_name = N'Gunluk_0300';

EXEC dbo.sp_add_jobserver
    @job_name = N'JobAdi_Gunluk';
GO`,
    rollback: `USE msdb;
GO
EXEC dbo.sp_delete_job @job_name = N'JobAdi_Gunluk', @delete_unused_schedule = 1;
GO`,
  },
};

export const REPO_PALETTE = [
  '#C86419',
  '#2364AA',
  '#1F7A52',
  '#7A548E',
  '#9A6B2F',
  '#2E7D87',
  '#A6423A',
  '#52606D',
];

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatFullDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.left = '-9999px';
  document.body.appendChild(el);
  el.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(el);
  return ok;
}

export function buildReleaseMarkdown(notes: ReleaseNote[], heading?: string): string {
  const today = formatFullDate(new Date().toISOString());
  const repos = Array.from(new Set(notes.map((n) => n.repoName)));
  const lines: string[] = [
    `# ${heading || `Canlı Geçiş Kontrol Listesi (${today})`}`,
    '',
    `**Repolar:** ${repos.map((r) => `\`${r}\``).join(', ')}`,
    '',
  ];

  const phases: NotePhase[] = ['pre', 'during', 'post'];
  for (const phase of phases) {
    const group = notes.filter((n) => n.phase === phase);
    if (group.length === 0) continue;

    lines.push(`## ${PHASE_META[phase].code} — ${PHASE_META[phase].label}`);
    lines.push('');

    for (const note of group) {
      const box = note.status === 'live_ok' ? '[x]' : '[ ]';
      const warn = note.isDestructive ? ' **[DİKKAT / RİSKLİ]**' : '';
      const target = note.targetDb ? ` \`${note.targetDb}\`` : '';
      const kindCode = KIND_META[note.kind]?.code ?? note.kind.toUpperCase();
      lines.push(`- ${box} **\`${note.repoName}\`** [${kindCode}]${target} — ${note.title}${warn}`);
      if (note.warningNote.trim()) {
        lines.push(`  - Uyarı: ${note.warningNote.trim()}`);
      }
      if (note.description.trim()) {
        lines.push(`  - Not: ${note.description.trim()}`);
      }
      if (note.scriptContent.trim()) {
        const fenceLang =
          note.scriptLanguage === 'text'
            ? ''
            : note.scriptLanguage === 'pgsql'
              ? 'sql'
              : note.scriptLanguage;
        lines.push(`  \`\`\`${fenceLang}`);
        for (const l of note.scriptContent.trimEnd().split('\n')) {
          lines.push(`  ${l}`);
        }
        lines.push('  ```');
      }
      if (note.rollbackContent.trim()) {
        lines.push('  - Eski yedek / Rollback kayıtlı');
      }
      if (note.ticketUrl.trim()) {
        lines.push(`  - Bağlantı: ${note.ticketUrl.trim()}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function buildReleaseRunMarkdown(run: ReleaseRun): string {
  const lines: string[] = [
    `# ${run.title}`,
    '',
    `**Tarih:** ${formatFullDate(run.completedAt)}`,
    `**Tamamlanan:** ${run.completedCount} / ${run.totalCount}`,
    `**Repolar:** ${run.repoNames.map((r) => `\`${r}\``).join(', ')}`,
  ];

  if (run.summary.trim()) {
    lines.push(`**Özet:** ${run.summary.trim()}`);
  }
  lines.push('');

  const phases: NotePhase[] = ['pre', 'during', 'post'];
  for (const phase of phases) {
    const group = run.items.filter((i) => i.phase === phase);
    if (group.length === 0) continue;

    lines.push(`## ${PHASE_META[phase].code} — ${PHASE_META[phase].label}`);
    lines.push('');
    for (const item of group) {
      const box = item.status === 'live_ok' ? '[x]' : '[ ]';
      const kindCode = KIND_META[item.kind]?.code ?? item.kind.toUpperCase();
      const target = item.targetDb ? ` \`${item.targetDb}\`` : '';
      lines.push(`- ${box} **\`${item.repoName}\`** [${kindCode}]${target} — ${item.title}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
