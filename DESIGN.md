---
name: Geçiş Notları
description: Swiss technical pre-flight folio for multi-repository production release scripts and checklists.
colors:
  rail-slate: "#1c2127"
  rail-slate-active: "#303945"
  rail-ink: "#efede8"
  rail-ink-muted: "#828b98"
  paper-canvas: "#f5f3ee"
  surface-white: "#ffffff"
  code-ground: "#f7f5f0"
  border-hairline: "#e2ddd2"
  spine-line: "#d6d0c3"
  ink-primary: "#171a1f"
  ink-secondary: "#4a505a"
  ink-muted: "#6e7580"
  signal-copper: "#c86419"
  status-pending: "#b8560d"
  status-pending-bg: "#fdf1e6"
  status-stage: "#1d5b98"
  status-stage-bg: "#ecf4fc"
  status-live: "#186d46"
  status-live-bg: "#e8f5ee"
  status-danger: "#b52e22"
  status-danger-bg: "#fdf0ee"
  dark-rail: "#101215"
  dark-canvas: "#16191e"
  dark-surface: "#1b1f25"
  dark-code: "#121519"
  dark-border: "#282d36"
  dark-ink: "#eceae4"
typography:
  title:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.02em"
  heading:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "14.5px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "11.5px"
    fontWeight: 500
    lineHeight: 1.3
  code:
    fontFamily: "JetBrains Mono Variable, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  xs: "3px"
  sm: "5px"
  md: "6px"
  lg: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "14px"
  lg: "20px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.rail-slate}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  button-signal:
    backgroundColor: "{colors.signal-copper}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
  input-control:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.sm}"
    height: "34px"
    padding: "0 10px"
---

## Overview

**Geçiş Notları** follows an **Operate-mode** Swiss Technical Folio ("Uçuş Kontrol Defteri") visual language built for high-clarity desktop use under live production release pressure. The interface relies on restrained tonal separation, hairline structural rules, tabular monospace telemetry, and a continuous **Phase Spine (`PRE → DEPLOY → POST`)** that anchors both daily triage and multi-repository release execution.

## Colors

- **Shell Hierarchy (Light Default):** Deep slate navigation rail (`#1c2127`) paired with warm archival paper (`#f5f3ee`) for the center list and crisp white (`#ffffff`) for the inline detail workbench.
- **Shell Hierarchy (Dark Mode):** Toggled via `data-theme="dark"` in `frontend/src/styles/tokens.css`, inverting into warm matte carbon layers (`#101215` rail, `#16191e` list, `#1b1f25` workbench, `#121519` code).
- **Semantic Meaning Only:** Color never serves as decoration.
  - `Bekliyor` / Operational Caution: Signal amber (`#b8560d` / `#eb9d4d`)
  - `Test / Stage OK`: Steel blue (`#1d5b98` / `#6cb0f5`)
  - `Canlı OK`: Calm emerald (`#186d46` / `#52c98d`)
  - `Riskli / Destructive`: Vermilion red (`#b52e22` / `#f07268`) — reserved strictly for destructive items (`isDestructive = true`).

## Typography

- **UI Workhorse:** Self-hosted `Geist Variable` across all navigation, labels, controls, and prose (`11px`–`18px` fixed desktop scale, no fluid `clamp()`).
- **Code & Telemetry:** Self-hosted `JetBrains Mono Variable` with `font-variant-numeric: tabular-nums` restricted strictly to code editors, counts, timestamps, phase codes (`PRE`/`DEPLOY`/`POST`), kind tags (`SQL`/`CLI`/`CFG`/`ADIM`), and branch names.

## Layout

- **Primary Workspace:** Full-viewport 3-pane desktop layout (`244px` fixed left rail | `364px` Phase Spine list | fluid detail workbench capped at `860px` centered measure).
- **Canlı Geçiş Modu:** Replaces the middle and right panes with a focused, multi-repository execution checklist capped at `920px` centered measure along a numbered vertical Phase Spine.
- **Signature Move — Phase Spine:** Vertical `1px` spine (`--spine-line`) uniting `PRE`, `DEPLOY`, and `POST` groups and individual status nodes (`hollow amber` → `ringed steel` → `solid emerald check`).

## Elevation & Depth

- **Flat Tonal Layering:** Primary surfaces declare separation via tonal shifts and `1px` hairline borders (`--border-hairline`) with zero drop shadows.
- **Floating Overlays Only:** Focused dialogs (`QuickCaptureModal`, `RepoModal`, `CommandPalette`, `BackupModal`) use a single offset elevation shadow (`--overlay-shadow`) over a muted scrim (`--overlay-scrim`).

## Shapes

- Crisp engineering geometry: `3px` micro-tags (`PRE`, `SQL`), `5px` buttons/inputs/selects, `6px` panels/code blocks, `8px` floating dialogs. No oversized `rounded-2xl` cards and no one-sided accent bars on rounded containers.

## Components

- **CodeBlockEditor & DiffCodeEditor (`Monaco Editor`):** Offline bundled VS Code editor with authentic `VS Code Dark+` (`#1E1E1E`, default) and `VS Code Light+` toggle, enhanced T-SQL (MSSQL) and PostgreSQL Monarch tokenizers (`SELECT`/`TOP`/`NOLOCK`/`DECLARE`/`CONCURRENTLY`/`RETURNING`, built-in functions, data types, `@variables`), SQL IntelliSense autocomplete, built-in `⌘F` find/replace, bracket pair colorization, one-click fullscreen expand (`Büyüt` / `Esc`) for code and side-by-side Diff, and guarded value synchronization so switching notes never triggers phantom saves.
- **Inline NoteDetail Workbench:** Direct auto-saving document workbench (550ms debounce + `⌘S`) with 3-step lifecycle stepper, uniform `34px` metadata strip, Script/Rollback tabs, and copy-to-advance inline micro-action (`⌘⇧C`).
- **Command Palette (`⌘K`) & Quick Capture (`⌘N`):** Keyboard-driven overlays with `⌘↵` save and `Esc` dismiss.

## Do's and Don'ts

- **Do** preserve flat hairline separation, compact desktop density, and semantic-only color discipline.
- **Do** distinguish operational caution notes (amber) from genuinely destructive steps (vermilion red).
- **Don't** introduce gradients, glassmorphism, KPI hero stat cards, eyebrow labels above headings, emojis in UI chrome, or nested card-in-card containers.
- **Don't** add modals for routine editing tasks that belong inline in the workbench.
