/** 保存されていた値を確かめる部品。範囲外や型違いは、丸めずに fallback へ戻す */

export type Unknown = Record<string, unknown>

export const objectOf = (value: unknown): Unknown =>
  typeof value === 'object' && value !== null ? (value as Unknown) : {}

export function numberOf(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && value >= min && value <= max ? value : fallback
}

export function integerOf(value: unknown, min: number, max: number, fallback: number): number {
  return Number.isInteger(value) ? numberOf(value, min, max, fallback) : fallback
}

export const booleanOf = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback)

export function oneOf<const T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  return choices.find((choice) => choice === value) ?? fallback
}
