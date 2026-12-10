import { useEffect, useRef, useState } from 'react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import type { ScriptLanguage } from '../types';
import {
  canFormatLanguage,
  ensureMonacoInitialized,
  formatCode,
  mapToMonacoLanguage,
} from '../utils/monacoSetup';

export type CodeEditorTheme = 'vscode-dark-plus' | 'vscode-light-plus';

interface CodeBlockEditorProps {
  value: string;
  language: ScriptLanguage;
  onChange?: (next: string) => void;
  onFormatError?: (message: string | null) => void;
  readOnly?: boolean;
  placeholder?: string;
  minHeight?: number;
  maxHeight?: number;
  editorTheme?: CodeEditorTheme;
}

export function CodeBlockEditor({
  value,
  language,
  onChange,
  onFormatError,
  readOnly = false,
  placeholder = 'Script, komut veya adım detaylarını buraya yazın...',
  minHeight = 180,
  maxHeight = 420,
  editorTheme = 'vscode-dark-plus',
}: CodeBlockEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const onChangeRef = useRef(onChange);
  const onFormatErrorRef = useRef(onFormatError);
  const languageRef = useRef(language);
  const isSyncingRef = useRef(false);
  const [contentHeight, setContentHeight] = useState(minHeight);

  onChangeRef.current = onChange;
  onFormatErrorRef.current = onFormatError;
  languageRef.current = language;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    ensureMonacoInitialized();

    const model = monaco.editor.createModel(value, mapToMonacoLanguage(language));

    const editor = monaco.editor.create(el, {
      model,
      theme: editorTheme,
      readOnly,
      domReadOnly: readOnly,
      automaticLayout: true,
      fontFamily: '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: 13,
      lineHeight: 21,
      fontLigatures: false,
      tabSize: 2,
      insertSpaces: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      wrappingIndent: 'same',
      lineNumbers: 'on',
      lineNumbersMinChars: 3,
      glyphMargin: false,
      folding: true,
      foldingHighlight: false,
      renderLineHighlight: readOnly ? 'none' : 'line',
      renderWhitespace: 'selection',
      bracketPairColorization: { enabled: true },
      matchBrackets: 'always',
      autoClosingBrackets: 'always',
      autoClosingQuotes: 'always',
      quickSuggestions: readOnly ? false : { other: true, comments: false, strings: false },
      suggestOnTriggerCharacters: !readOnly,
      acceptSuggestionOnEnter: 'on',
      overviewRulerLanes: 0,
      hideCursorInOverviewRuler: true,
      overviewRulerBorder: false,
      contextmenu: true,
      padding: { top: 10, bottom: 10 },
      scrollbar: {
        verticalScrollbarSize: 8,
        horizontalScrollbarSize: 8,
        useShadows: false,
        alwaysConsumeMouseWheel: false,
      },
    });

    editorRef.current = editor;

    const updateDynamicHeight = () => {
      const measured = editor.getContentHeight();
      const clamped = Math.max(minHeight, Math.min(maxHeight, measured));
      setContentHeight(clamped);
    };

    const contentSizeSub = editor.onDidContentSizeChange(updateDynamicHeight);
    updateDynamicHeight();

    const changeSub = editor.onDidChangeModelContent(() => {
      if (!isSyncingRef.current && onChangeRef.current) {
        onChangeRef.current(editor.getValue());
      }
    });

    // Bind both Cmd+A and Ctrl+A cleanly for macOS & Windows users
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyA, () => {
      editor.trigger('keyboard', 'editor.action.selectAll', null);
    });
    editor.addCommand(monaco.KeyMod.WinCtrl | monaco.KeyCode.KeyA, () => {
      editor.trigger('keyboard', 'editor.action.selectAll', null);
    });

    // Shift+Alt+F and Cmd/Ctrl+Shift+F format action inside Monaco
    editor.addAction({
      id: 'gecis-notlari-format-code',
      label: 'Kodu Formatla (SQL / JSON)',
      keybindings: [
        monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF,
        monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF,
      ],
      run: (ed) => {
        if (ed.getOption(monaco.editor.EditorOption.readOnly)) return;
        const lang = languageRef.current;
        if (!canFormatLanguage(lang)) return;
        const current = ed.getValue();
        const res = formatCode(current, lang);
        if (res.error) {
          onFormatErrorRef.current?.(res.error);
          return;
        }
        onFormatErrorRef.current?.(null);
        if (res.formatted !== current) {
          ed.executeEdits('format', [
            {
              range: ed.getModel()!.getFullModelRange(),
              text: res.formatted,
              forceMoveMarkers: true,
            },
          ]);
        }
      },
    });

    return () => {
      changeSub.dispose();
      contentSizeSub.dispose();
      editor.dispose();
      model.dispose();
      editorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, minHeight, maxHeight]);

  // Sync external value without triggering phantom onChange
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.getValue() !== value) {
      isSyncingRef.current = true;
      try {
        editor.setValue(value);
      } finally {
        isSyncingRef.current = false;
      }
    }
  }, [value]);

  // Update language dynamically
  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!model) return;
    monaco.editor.setModelLanguage(model, mapToMonacoLanguage(language));
  }, [language]);

  // Update editor theme dynamically
  useEffect(() => {
    monaco.editor.setTheme(editorTheme);
  }, [editorTheme]);

  const isDarkSurface = editorTheme === 'vscode-dark-plus';

  return (
    <div
      className="relative w-full overflow-hidden rounded-[6px]"
      style={{
        height: `${contentHeight}px`,
        backgroundColor: isDarkSurface ? '#1E1E1E' : '#FAFAFA',
        border: isDarkSurface
          ? '1px solid #2E323B'
          : '1px solid var(--border-hairline)',
      }}
    >
      <div ref={containerRef} className="h-full w-full" />
      {!value && placeholder && (
        <div
          className="font-mono-tech pointer-events-none absolute top-[10px] left-[54px] right-4 truncate text-[12.5px]"
          style={{ color: isDarkSurface ? '#6E7681' : '#8C929B' }}
        >
          {placeholder}
        </div>
      )}
    </div>
  );
}
