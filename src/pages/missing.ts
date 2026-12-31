// What each browser says when a page's file didn't come. Chrome, Firefox, then Safari.
const MISSING = /dynamically imported module|Importing a module script failed|preload CSS|MIME type/i

export const isMissingPage = (error: unknown): boolean => error instanceof Error && MISSING.test(error.message)

// Reloading by itself is worth one try. If this page is already a reload, that didn't help, and
// going again would never stop.
export function shouldReload(): boolean {
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  return navigator.onLine && visit !== undefined && visit.type !== 'reload'
}
