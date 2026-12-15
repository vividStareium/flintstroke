// Each bundled Monaco locale initializes the same global slot. Capture its
// table as soon as that module runs, before the next pack replaces it.
export const editorRuntime = globalThis as typeof globalThis & {
  _VSCODE_NLS_MESSAGES?: string[]
  _VSCODE_NLS_LANGUAGE?: string
}
