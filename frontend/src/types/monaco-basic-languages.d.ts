declare module 'monaco-editor/esm/vs/basic-languages/*' {
  import type * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
  export const conf: monaco.languages.LanguageConfiguration;
  export const language: monaco.languages.IMonarchLanguage;
}

declare module 'monaco-editor/esm/vs/editor/editor.worker?worker' {
  export default class MonacoEditorWorker extends Worker {
    constructor();
  }
}

