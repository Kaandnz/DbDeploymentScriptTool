# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

C# (.NET + SQLite + ASP.NET Core Minimal API hosted inside a Photino.NET native desktop shell) with a React (TypeScript, Vite, Tailwind CSS) UI, packaged as a standalone local desktop application for macOS and Windows.

## Users

A single software developer working across multiple repositories who performs production releases ("canlı geçiş") and must execute manual scripts or operational steps without missing any item under release pressure.

## Product Purpose

Prevent manual production deployment scripts and operational steps from being forgotten across multiple repositories.

Success means:
- Recording a manual release task in seconds during daily development while context is fresh.
- Seeing at a glance which repositories have pending tasks waiting for production.
- Running through a calm, phase-ordered checklist during a live release (Pre-deploy → Deploy → Post-deploy) with one-click script copying and clear status tracking.

## Positioning

Purpose-built for multi-repository production release execution rather than general note-taking. Combines per-repo pending visibility, deployment phase ordering, syntax-highlighted script and rollback blocks, and a focused live Release Checklist Mode in a local desktop tool.

## Operating Context

- Personal desktop tool running locally on macOS and Windows; each machine stores its own SQLite database with no cloud sync or authentication.
- Used in two distinct moments:
  1. **Capture during coding:** quickly logging a SQL migration, CLI command, config/env change, or manual step tied to a repository and PR/ticket.
  2. **Execution during live release:** selecting one or more repositories going live and stepping through every pending item in order without skipping or misfiring.
- Supported task types:
  - SQL scripts (migration, update, seed, etc.)
  - Terminal / CLI commands (bash, PowerShell, docker, dotnet, etc.)
  - Config / Env / Secret changes
  - Manual operational steps (cache flush, job/cron toggle, service restart, etc.)
  - Optional rollback (revert) script and PR / Ticket reference links
- Item lifecycle: `Bekliyor` (Pending) → `Test/Stage OK` → `Canlı OK` (Archived with timestamp).

## Capabilities and Constraints

- **Local-only persistence:** Single SQLite database file per device, plus JSON export/import for manual backup or transfer.
- **Copy-only safety:** Scripts and commands are copied to clipboard with one click rather than auto-executed against production environments.
- **Multi-repo Release Mode:** Select multiple repositories for a deployment window to produce a single ordered checklist grouped by phase (`Deploy Öncesi`, `Deploy Sırası`, `Deploy Sonrası`).
- **Risk visibility:** Support explicit warnings (e.g., destructive action / backup required) and dedicated rollback script areas per note.
- **Search and archive:** Fast filtering across pending and archived (`Canlı OK`) release notes.
- **UI language:** Turkish (`Geçiş Notları`).

## Brand Commitments

- Application name: **Geçiş Notları** (`GecisNotlari`).
- Anti-goal: Must look and feel like a crafted, restrained desktop engineering tool (Operate mode) — never generic AI-generated SaaS templates (no decorative purple gradients, hero KPI cards, emoji headings, or nested card clutter).

## Product Principles

1. **Zero-friction capture:** Adding a release note while mid-task must take seconds with minimal required fields.
2. **Unmistakable release readiness:** Pending counts per repository and execution order (Pre → Deploy → Post) must be legible at a glance.
3. **Safe under pressure:** Highlight risky scripts and rollback steps clearly; copy cleanly without risk of accidental execution.
4. **Disappear into the work:** Keyboard-friendly, consistent, calm desktop interface where every pixel serves the deployment task.
