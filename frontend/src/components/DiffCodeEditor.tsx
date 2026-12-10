import { useEffect, useRef, useState } from 'react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import { Columns2, Rows2 } from 'lucide-react';
import type { ScriptLanguage } from '../types';
import { ensureMonacoInitialized, mapToMonacoLanguage } from '../utils/monacoSetup';
import type { CodeEditorTheme } from './CodeBlockEditor';

interface DiffCodeEditorProps {
  original: string;
  modified: string;
  language: ScriptLanguage;
  editorTheme?: CodeEditorTheme;
  originalLabel?: string;
  modifiedLabel?: string;
  onChangeModified?: (next: string) => void;
  height?: number;
  fillHeight?: boolean;
}

export function DiffCodeEditor({
  original,
  modified,
  language,
  editorTheme = 'vscode-dark-plus',
  originalLabel = 'Eski Yedek / Rollback',
  modifiedLabel = 'Yeni Script / SP',
  onChangeModified,
  height = 420,
  fillHeight = false,
}: DiffCodeEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const diffEditorRef = useRef<monaco.editor.IStandaloneDiffEditor | null>(null);
  const originalModelRef = useRef<monaco.editor.ITextModel | null>(null);
  const modifiedModelRef = useRef<monaco.editor.ITextModel | null>(null);
  const onChangeRef = useRef(onChangeModified);
  const isSyncingRef = useRef(false);
  const [sideBySide, setSideBySide] = useState(true);

  onChangeRef.current = onChangeModified;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    ensureMonacoInitialized();

    const monacoLang = mapToMonacoLanguage(language);
    const origModel = monaco.editor.createModel(original, monacoLang);
    const modModel = monaco.editor.createModel(modified, monacoLang);
    originalModelRef.current = origModel;
    modifiedModelRef.current = modModel;

    const diffEditor = monaco.editor.createDiffEditor(el, {
      theme: editorTheme,
      automaticLayout: true,
      renderSideBySide: sideBySide,
      useInlineViewWhenSpaceIsLimited: false,
      enableSplitViewResizing: true,
      originalEditable: false,
      readOnly: !onChangeRef.current,
      ignoreTrimWhitespace: false,
      renderIndicators: true,
      diffAlgorithm: 'advanced',
      fontFamily: '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: 12.5,
      lineHeight: 20,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      lineNumbersMinChars: 3,
      overviewRulerLanes: 0,
      padding: { top: 8, bottom: 8 },
      scrollbar: {
        verticalScrollbarSize: 8,
        horizontalScrollbarSize: 8,
        useShadows: false,
      },
    });

    diffEditor.setModel({
      original: origModel,
      modified: modModel,
    });

    diffEditorRef.current = diffEditor;

    // Ensure Cmd+A / Ctrl+A work reliably on both diff panes
    for (const pane of [diffEditor.getOriginalEditor(), diffEditor.getModifiedEditor()]) {
      pane.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyA, () => {
        pane.trigger('keyboard', 'editor.action.selectAll', null);
      });
      pane.addCommand(monaco.KeyMod.WinCtrl | monaco.KeyCode.KeyA, () => {
        pane.trigger('keyboard', 'editor.action.selectAll', null);
      });
    }

    const sub = modModel.onDidChangeContent(() => {
      if (!isSyncingRef.current && onChangeRef.current) {
        onChangeRef.current(modModel.getValue());
      }
    });

    return () => {
      sub.dispose();
      diffEditor.dispose();
      origModel.dispose();
      modModel.dispose();
      diffEditorRef.current = null;
      originalModelRef.current = null;
      modifiedModelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const model = originalModelRef.current;
    if (model && model.getValue() !== original) {
      model.setValue(original);
    }
  }, [original]);

  useEffect(() => {
    const model = modifiedModelRef.current;
    if (model && model.getValue() !== modified) {
      isSyncingRef.current = true;
      try {
        model.setValue(modified);
      } finally {
        isSyncingRef.current = false;
      }
    }
  }, [modified]);

  useEffect(() => {
    const lang = mapToMonacoLanguage(language);
    if (originalModelRef.current) monaco.editor.setModelLanguage(originalModelRef.current, lang);
    if (modifiedModelRef.current) monaco.editor.setModelLanguage(modifiedModelRef.current, lang);
  }, [language]);

  useEffect(() => {
    monaco.editor.setTheme(editorTheme);
  }, [editorTheme]);

  useEffect(() => {
    diffEditorRef.current?.updateOptions({ renderSideBySide: sideBySide });
  }, [sideBySide]);

  const isDarkSurface = editorTheme === 'vscode-dark-plus';

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-[6px] ${fillHeight ? 'h-full w-full' : ''}`}
      style={{
        border: isDarkSurface ? '1px solid #2E323B' : '1px solid var(--border-hairline)',
        backgroundColor: isDarkSurface ? '#1E1E1E' : '#FAFAFA',
      }}
    >
      {/* Diff header bar */}
      <div
        className="no-select flex shrink-0 items-center justify-between gap-2 px-3 py-1.5 text-[11px]"
        style={{
          backgroundColor: isDarkSurface ? '#252526' : '#F2F1EC',
          borderBottom: isDarkSurface ? '1px solid #33363E' : '1px solid var(--border-hairline)',
          color: isDarkSurface ? '#C5C8CE' : 'var(--ink-secondary)',
        }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex items-center gap-1.5 truncate font-medium">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#F07268' }} />
            <span>{originalLabel}</span>
          </span>
          <span style={{ opacity: 0.45 }}>→</span>
          <span className="flex items-center gap-1.5 truncate font-medium">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#52C98D' }} />
            <span>{modifiedLabel}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setSideBySide((v) => !v)}
          className="flex shrink-0 items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11px] font-medium transition-colors"
          style={{
            backgroundColor: isDarkSurface ? '#33363E' : '#FFFFFF',
            color: isDarkSurface ? '#E6E8EC' : 'var(--ink-primary)',
            border: isDarkSurface ? '1px solid #444852' : '1px solid var(--border-hairline)',
          }}
        >
          {sideBySide ? (
            <>
              <Rows2 size={11.5} />
              <span>Satır içi</span>
            </>
          ) : (
            <>
              <Columns2 size={11.5} />
              <span>Yan yana</span>
            </>
          )}
        </button>
      </div>

      <div
        ref={containerRef}
        style={fillHeight ? undefined : { height: `${height}px` }}
        className={fillHeight ? 'min-h-0 flex-1 w-full' : 'w-full'}
      />
    </div>
  );
}
