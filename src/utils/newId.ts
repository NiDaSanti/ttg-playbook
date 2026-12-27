// crypto.randomUUID is missing when a phone opens the dev server over plain http.
export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
