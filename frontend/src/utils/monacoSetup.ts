import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import 'monaco-editor/esm/vs/editor/editor.all';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import * as sqlLang from 'monaco-editor/esm/vs/basic-languages/sql/sql';
import * as pgsqlLang from 'monaco-editor/esm/vs/basic-languages/pgsql/pgsql';
import * as shellLang from 'monaco-editor/esm/vs/basic-languages/shell/shell';
import * as powershellLang from 'monaco-editor/esm/vs/basic-languages/powershell/powershell';
import * as yamlLang from 'monaco-editor/esm/vs/basic-languages/yaml/yaml';
import { format as formatSql } from 'sql-formatter';
import type { ScriptLanguage } from '../types';

let initialized = false;

const EXTRA_SQL_KEYWORDS = [
  'TOP',
  'NOLOCK',
  'READUNCOMMITTED',
  'UPDLOCK',
  'ROWLOCK',
  'HOLDLOCK',
  'OUTPUT',
  'INSERTED',
  'DELETED',
  'MERGE',
  'MATCHED',
  'IDENTITY',
  'GO',
  'TRY',
  'CATCH',
  'THROW',
  'PRINT',
  'USE',
  'NOCOUNT',
  'CONCURRENTLY',
  'RETURNING',
  'ILIKE',
  'CONFLICT',
  'DO',
  'NOTHING',
  'LIMIT',
  'OFFSET',
  'SERIAL',
  'BIGSERIAL',
  'JSONB',
  'TIMESTAMPTZ',
  'UUID',
  'NVARCHAR',
  'NCHAR',
  'DATETIME2',
  'DATETIMEOFFSET',
  'UNIQUEIDENTIFIER',
  'BIT',
  'TINYINT',
  'SMALLINT',
  'BIGINT',
  'VARBINARY',
  'BYTEA',
  'MATERIALIZED',
  'PARTITION',
  'OVER',
  'QUALIFY',
  'IF',
  'EXISTS',
];

const EXTRA_SQL_FUNCTIONS = [
  'GETDATE',
  'GETUTCDATE',
  'SYSDATETIME',
  'SYSUTCDATETIME',
  'DATEADD',
  'DATEDIFF',
  'DATETRUNC',
  'DATE_TRUNC',
  'NOW',
  'COALESCE',
  'ISNULL',
  'NULLIF',
  'IIF',
  'TRY_CAST',
  'TRY_CONVERT',
  'CAST',
  'CONVERT',
  'COUNT',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
  'STRING_AGG',
  'JSON_VALUE',
  'JSON_QUERY',
  'JSONB_SET',
  'ROW_NUMBER',
  'RANK',
  'DENSE_RANK',
  'NEWID',
  'GEN_RANDOM_UUID',
  'SCOPE_IDENTITY',
  'LEN',
  'LENGTH',
  'TRIM',
  'LTRIM',
  'RTRIM',
  'LOWER',
  'UPPER',
  'REPLACE',
  'SUBSTRING',
  'CONCAT',
];

const SQL_DATA_TYPES = [
  'INT',
  'INTEGER',
  'BIGINT',
  'SMALLINT',
  'TINYINT',
  'BIT',
  'BOOLEAN',
  'BOOL',
  'DECIMAL',
  'NUMERIC',
  'FLOAT',
  'REAL',
  'MONEY',
  'VARCHAR',
  'NVARCHAR',
  'CHAR',
  'NCHAR',
  'TEXT',
  'UNIQUEIDENTIFIER',
  'UUID',
  'DATE',
  'TIME',
  'DATETIME',
  'DATETIME2',
  'SMALLDATETIME',
  'DATETIMEOFFSET',
  'TIMESTAMP',
  'TIMESTAMPTZ',
  'INTERVAL',
  'JSON',
  'JSONB',
  'XML',
  'BINARY',
  'VARBINARY',
  'BYTEA',
  'SERIAL',
  'BIGSERIAL',
];

const SQL_AUTOCOMPLETE_SNIPPETS: Array<{
  label: string;
  insertText: string;
  detail: string;
  isSnippet?: boolean;
}> = [
  {
    label: 'SELECT TOP',
    insertText: 'SELECT TOP ${1:100} *\nFROM ${2:dbo.TableName} WITH (NOLOCK)\nWHERE ${3:1 = 1};',
    detail: 'T-SQL SELECT TOP şablonu',
    isSnippet: true,
  },
  {
    label: 'BEGIN TRAN',
    insertText: 'BEGIN TRANSACTION;\n\n${1:-- SQL}\n\nCOMMIT TRANSACTION;',
    detail: 'Güvenli transaction bloğu',
    isSnippet: true,
  },
  {
    label: 'UPDATE SAFE',
    insertText:
      'BEGIN;\n\nSELECT COUNT(*) AS affected_rows\nFROM ${1:table_name}\nWHERE ${2:condition};\n\nUPDATE ${1:table_name}\nSET ${3:column = value}\nWHERE ${2:condition};\n\nCOMMIT;',
    detail: 'Önce sayım kontrollü UPDATE',
    isSnippet: true,
  },
  {
    label: 'CREATE INDEX CONCURRENTLY',
    insertText:
      'CREATE INDEX CONCURRENTLY IF NOT EXISTS ${1:ix_name}\nON ${2:table_name} (${3:column_name});',
    detail: 'PostgreSQL kilitsiz indeks',
    isSnippet: true,
  },
  {
    label: 'WITH (NOLOCK)',
    insertText: 'WITH (NOLOCK)',
    detail: 'MSSQL tablo ipucu',
  },
];

function buildEnhancedSqlMonarch(
  base: monaco.languages.IMonarchLanguage
): monaco.languages.IMonarchLanguage {
  const existingKeywords = Array.isArray(base.keywords) ? (base.keywords as string[]) : [];
  const existingBuiltins = Array.isArray(base.builtinFunctions)
    ? (base.builtinFunctions as string[])
    : [];

  const typeSet = new Set(SQL_DATA_TYPES);
  const keywordSet = new Set([...existingKeywords, ...EXTRA_SQL_KEYWORDS]);
  for (const t of typeSet) keywordSet.delete(t);

  const builtinSet = new Set([...existingBuiltins, ...EXTRA_SQL_FUNCTIONS]);

  const baseRoot = Array.isArray(base.tokenizer?.root) ? base.tokenizer.root : [];
  // Inject explicit @variable / $1 parameter & ::cast highlighting ahead of identifier rules
  const customPrefix: monaco.languages.IMonarchLanguageRule[] = [
    [/@@[A-Za-z_]\w*/, 'variable.predefined'],
    [/@[A-Za-z_]\w*/, 'variable'],
    [/\$[0-9]+/, 'variable'],
    [/::/, 'operator'],
  ];

  // Replace the generic word matcher to also separate SQL data types
  const enhancedRoot: monaco.languages.IMonarchLanguageRule[] = [
    ...customPrefix,
    ...baseRoot.map((rule) => {
      if (
        Array.isArray(rule) &&
        rule[0] instanceof RegExp &&
        rule[0].source === '[\\w@#$]+'
      ) {
        return [
          /[\w@#$]+/,
          {
            cases: {
              '@types': 'type',
              '@builtinVariables': 'variable.predefined',
              '@builtinFunctions': 'predefined',
              '@operators': 'keyword.operator',
              '@keywords': 'keyword',
              '@default': 'identifier',
            },
          },
        ] as monaco.languages.IMonarchLanguageRule;
      }
      return rule;
    }),
  ];

  return {
    ...base,
    ignoreCase: true,
    types: Array.from(typeSet),
    keywords: Array.from(keywordSet),
    builtinFunctions: Array.from(builtinSet),
    tokenizer: {
      ...base.tokenizer,
      root: enhancedRoot,
    },
  };
}

const JSON_MONARCH: monaco.languages.IMonarchLanguage = {
  defaultToken: '',
  tokenPostfix: '.json',
  brackets: [
    { open: '{', close: '}', token: 'delimiter.curly' },
    { open: '[', close: ']', token: 'delimiter.square' },
  ],
  keywords: ['true', 'false', 'null'],
  tokenizer: {
    root: [
      [/\s+/, 'white'],
      [/"([^"\\]|\\.)*"(?=\s*:)/, 'property'],
      [/"([^"\\]|\\.)*"/, 'string'],
      [/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/, 'number'],
      [/\b(true|false|null)\b/, 'keyword'],
      [/[{}[\]]/, '@brackets'],
      [/[:,]/, 'delimiter'],
    ],
  },
};

export function ensureMonacoInitialized(): void {
  if (initialized) return;
  initialized = true;

  // Bundle Monaco's real offline editor worker via Vite so Diff Editor & background editing work offline
  const globalScope = window as unknown as {
    MonacoEnvironment?: { getWorker: () => Worker };
  };
  if (!globalScope.MonacoEnvironment) {
    globalScope.MonacoEnvironment = {
      getWorker() {
        return new EditorWorker();
      },
    };
  }

  // Register languages explicitly (offline, zero worker)
  const register = (
    id: string,
    conf: monaco.languages.LanguageConfiguration | null,
    lang: monaco.languages.IMonarchLanguage
  ) => {
    if (!monaco.languages.getLanguages().some((l) => l.id === id)) {
      monaco.languages.register({ id });
    }
    if (conf) {
      monaco.languages.setLanguageConfiguration(id, conf);
    }
    monaco.languages.setMonarchTokensProvider(id, lang);
  };

  register(
    'sql',
    sqlLang.conf as monaco.languages.LanguageConfiguration,
    buildEnhancedSqlMonarch(sqlLang.language as monaco.languages.IMonarchLanguage)
  );
  register(
    'pgsql',
    pgsqlLang.conf as monaco.languages.LanguageConfiguration,
    buildEnhancedSqlMonarch(pgsqlLang.language as monaco.languages.IMonarchLanguage)
  );
  register(
    'shell',
    shellLang.conf as monaco.languages.LanguageConfiguration,
    shellLang.language as monaco.languages.IMonarchLanguage
  );
  register(
    'powershell',
    powershellLang.conf as monaco.languages.LanguageConfiguration,
    powershellLang.language as monaco.languages.IMonarchLanguage
  );
  register(
    'yaml',
    yamlLang.conf as monaco.languages.LanguageConfiguration,
    yamlLang.language as monaco.languages.IMonarchLanguage
  );
  register(
    'json-folio',
    {
      brackets: [
        ['{', '}'],
        ['[', ']'],
      ],
      autoClosingPairs: [
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '"', close: '"' },
      ],
    },
    JSON_MONARCH
  );

  // Authentic VS Code Dark+ & SSMS-grade theme
  monaco.editor.defineTheme('vscode-dark-plus', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: '', foreground: 'D4D4D4', background: '1E1E1E' },
      { token: 'keyword', foreground: '569CD6', fontStyle: 'bold' },
      { token: 'keyword.block', foreground: 'C586C0', fontStyle: 'bold' },
      { token: 'keyword.choice', foreground: 'C586C0', fontStyle: 'bold' },
      { token: 'keyword.try', foreground: 'C586C0', fontStyle: 'bold' },
      { token: 'keyword.catch', foreground: 'C586C0', fontStyle: 'bold' },
      { token: 'keyword.operator', foreground: '569CD6' },
      { token: 'predefined', foreground: 'DCDCAA' },
      { token: 'type', foreground: '4EC9B0' },
      { token: 'variable', foreground: '9CDCFE' },
      { token: 'variable.predefined', foreground: '4FC1FF' },
      { token: 'property', foreground: '9CDCFE' },
      { token: 'string', foreground: 'CE9178' },
      { token: 'string.sql', foreground: 'CE9178' },
      { token: 'number', foreground: 'B5CEA8' },
      { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
      { token: 'comment.quote', foreground: '6A9955', fontStyle: 'italic' },
      { token: 'operator', foreground: 'D4D4D4' },
      { token: 'identifier', foreground: 'D4D4D4' },
      { token: 'identifier.quote', foreground: '9CDCFE' },
      { token: 'delimiter', foreground: 'D4D4D4' },
    ],
    colors: {
      'editor.background': '#1E1E1E',
      'editor.foreground': '#D4D4D4',
      'editor.lineHighlightBackground': '#282828',
      'editor.selectionBackground': '#264F78',
      'editor.inactiveSelectionBackground': '#3A3D41',
      'editorLineNumber.foreground': '#6E7681',
      'editorLineNumber.activeForeground': '#C6C6C6',
      'editorGutter.background': '#1E1E1E',
      'editorCursor.foreground': '#AEAFAD',
      'editorIndentGuide.background1': '#2F2F2F',
      'editorIndentGuide.activeBackground1': '#505050',
      'editorBracketMatch.background': '#0D3A58',
      'editorBracketMatch.border': '#569CD6',
      'editorSuggestWidget.background': '#252526',
      'editorSuggestWidget.border': '#3C3C3C',
      'editorSuggestWidget.selectedBackground': '#04395E',
      'editorSuggestWidget.foreground': '#D4D4D4',
      'editorSuggestWidget.highlightForeground': '#2AAAFF',
      'editorWidget.background': '#252526',
      'editorWidget.border': '#3C3C3C',
    },
  });

  // Authentic VS Code Light+ / SSMS Light theme
  monaco.editor.defineTheme('vscode-light-plus', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: '', foreground: '1E1E1E', background: 'FFFFFF' },
      { token: 'keyword', foreground: '0000FF', fontStyle: 'bold' },
      { token: 'keyword.block', foreground: 'AF00DB', fontStyle: 'bold' },
      { token: 'keyword.choice', foreground: 'AF00DB', fontStyle: 'bold' },
      { token: 'keyword.try', foreground: 'AF00DB', fontStyle: 'bold' },
      { token: 'keyword.catch', foreground: 'AF00DB', fontStyle: 'bold' },
      { token: 'keyword.operator', foreground: '0000FF' },
      { token: 'predefined', foreground: '795E26' },
      { token: 'type', foreground: '267F99' },
      { token: 'variable', foreground: '001080' },
      { token: 'variable.predefined', foreground: '0070C1' },
      { token: 'property', foreground: '0451A5' },
      { token: 'string', foreground: 'A31515' },
      { token: 'string.sql', foreground: 'A31515' },
      { token: 'number', foreground: '098658' },
      { token: 'comment', foreground: '008000', fontStyle: 'italic' },
      { token: 'comment.quote', foreground: '008000', fontStyle: 'italic' },
      { token: 'operator', foreground: '333333' },
      { token: 'identifier', foreground: '1E1E1E' },
      { token: 'identifier.quote', foreground: '001080' },
    ],
    colors: {
      'editor.background': '#FAFAFA',
      'editor.foreground': '#1E1E1E',
      'editor.lineHighlightBackground': '#F0F1F4',
      'editor.selectionBackground': '#ADD6FF',
      'editorLineNumber.foreground': '#8C929B',
      'editorLineNumber.activeForeground': '#1E1E1E',
      'editorGutter.background': '#FAFAFA',
      'editorCursor.foreground': '#1E1E1E',
      'editorBracketMatch.background': '#DCEBFF',
      'editorBracketMatch.border': '#0066BF',
    },
  });

  // Register IntelliSense completion provider for both T-SQL (sql) and PostgreSQL (pgsql)
  const allKeywords = Array.from(
    new Set([
      ...((sqlLang.language.keywords as string[]) ?? []),
      ...((pgsqlLang.language.keywords as string[]) ?? []),
      ...EXTRA_SQL_KEYWORDS,
    ])
  );
  const allOperators = ['AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'EXISTS', 'BETWEEN', 'LIKE', 'ILIKE'];

  for (const langId of ['sql', 'pgsql']) {
    monaco.languages.registerCompletionItemProvider(langId, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const range: monaco.IRange = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };

        const suggestions: monaco.languages.CompletionItem[] = [
          ...SQL_AUTOCOMPLETE_SNIPPETS.map((s) => ({
            label: s.label,
            kind: monaco.languages.CompletionItemKind.Snippet,
            insertText: s.insertText,
            insertTextRules: s.isSnippet
              ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
              : undefined,
            detail: s.detail,
            range,
          })),
          ...EXTRA_SQL_FUNCTIONS.map((fn) => ({
            label: fn,
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: `${fn}($0)`,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: 'SQL Fonksiyon',
            range,
          })),
          ...SQL_DATA_TYPES.map((dt) => ({
            label: dt,
            kind: monaco.languages.CompletionItemKind.TypeParameter,
            insertText: dt,
            detail: 'Veri Tipi',
            range,
          })),
          ...allOperators.map((op) => ({
            label: op,
            kind: monaco.languages.CompletionItemKind.Operator,
            insertText: op,
            detail: 'Operatör',
            range,
          })),
          ...allKeywords.map((kw) => ({
            label: kw,
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: kw,
            detail: 'SQL Keyword',
            range,
          })),
        ];

        return { suggestions };
      },
    });
  }
}

export function mapToMonacoLanguage(language: ScriptLanguage): string {
  switch (language) {
    case 'sql':
      return 'sql';
    case 'pgsql':
      return 'pgsql';
    case 'bash':
      return 'shell';
    case 'powershell':
      return 'powershell';
    case 'json':
      return 'json-folio';
    case 'yaml':
      return 'yaml';
    default:
      return 'plaintext';
  }
}

export function canFormatLanguage(language: ScriptLanguage): boolean {
  return language === 'sql' || language === 'pgsql' || language === 'json';
}

export function formatCode(
  code: string,
  language: ScriptLanguage
): { formatted: string; error?: string } {
  const trimmed = code.trim();
  if (!trimmed) return { formatted: code };

  if (language === 'json') {
    try {
      const parsed = JSON.parse(trimmed);
      return { formatted: JSON.stringify(parsed, null, 2) };
    } catch (err) {
      return {
        formatted: code,
        error: err instanceof Error ? `JSON sözdizimi hatası: ${err.message}` : 'Geçersiz JSON.',
      };
    }
  }

  if (language === 'sql' || language === 'pgsql') {
    const looksPostgres =
      language === 'pgsql' ||
      /\b(CONCURRENTLY|RETURNING|ILIKE|JSONB|TIMESTAMPTZ|INTERVAL|SERIAL|BIGSERIAL)\b/i.test(
        trimmed
      ) ||
      /::[A-Za-z_]/.test(trimmed);

    const primaryDialect = looksPostgres ? 'postgresql' : 'tsql';
    const fallbackDialect = looksPostgres ? 'tsql' : 'postgresql';

    try {
      const out = formatSql(trimmed, {
        language: primaryDialect,
        keywordCase: 'upper',
        dataTypeCase: 'upper',
        functionCase: 'upper',
        tabWidth: 2,
        linesBetweenQueries: 2,
      });
      return { formatted: out };
    } catch {
      try {
        const out = formatSql(trimmed, {
          language: fallbackDialect,
          keywordCase: 'upper',
          dataTypeCase: 'upper',
          functionCase: 'upper',
          tabWidth: 2,
          linesBetweenQueries: 2,
        });
        return { formatted: out };
      } catch {
        try {
          const out = formatSql(trimmed, {
            language: 'sql',
            keywordCase: 'upper',
            tabWidth: 2,
          });
          return { formatted: out };
        } catch (err) {
          return {
            formatted: code,
            error: err instanceof Error ? `SQL formatlanamadı: ${err.message}` : 'SQL formatlanamadı.',
          };
        }
      }
    }
  }

  return { formatted: code };
}
