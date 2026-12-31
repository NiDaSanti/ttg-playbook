import { expect, test } from 'vitest'
import page from '../index.html?raw'
import settings from '../netlify.toml?raw'

test('the live site allows the theme script in index.html, and no other script written in the page', async () => {
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => code)
  expect(scripts).toHaveLength(1)
  // The build fills this in.
  const built = scripts[0].replaceAll('%DEV%', 'false')
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(built)))
  const hash = `sha256-${btoa(String.fromCharCode(...bytes))}`
  expect(settings, `Put '${hash}' in script-src in netlify.toml`).toContain(`script-src 'self' '${hash}';`)
  expect(settings).not.toMatch(/script-src[^;]*unsafe/)
})

test('a missing file says it’s missing, before every other address gets the app', () => {
  expect(settings.indexOf('from = "/assets/*"')).toBeGreaterThan(0)
  expect(settings.indexOf('from = "/assets/*"')).toBeLessThan(settings.indexOf('from = "/*"'))
})
