import { describe, expect, it } from 'vitest'
import css from './colors.css?raw'

function rolesOf(scheme: 'light' | 'dark'): Map<string, string> {
  const block = css.match(new RegExp(`^\\[data-omr-color-scheme='${scheme}'\\] \\{([^}]*)\\}`, 'm'))![1]!
  return new Map([...block.matchAll(/--omr-color-([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]))
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

describe.each(['light', 'dark'] as const)('%s の配色', (scheme) => {
  const roles = rolesOf(scheme)

  it('えんじ色から作られている', () => {
    expect(roles.get('primary-container')).toBe('#9f353a')
    expect(roles.get('primary')).toBe(scheme === 'light' ? '#7f1d25' : '#ffb3b2')
  })

  it.each([
    ['on-primary', 'primary'],
    ['on-primary-container', 'primary-container'],
    ['on-secondary-container', 'secondary-container'],
    ['on-surface', 'surface'],
    ['on-surface', 'surface-container'],
    ['on-surface-variant', 'surface-container'],
    ['on-error', 'error'],
    ['inverse-on-surface', 'inverse-surface'],
  ])('%s と %s の文字が読める(4.5:1 以上)', (text, background) => {
    expect(contrast(roles.get(text)!, roles.get(background)!)).toBeGreaterThanOrEqual(4.5)
  })
})
