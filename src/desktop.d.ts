interface Window {
  desktop: {
    language: string
    setLanguage: (language: string) => Promise<void>
    frame: (action: string) => void
    store: (key: string, ...args: unknown[]) => Promise<any>
  }
}
