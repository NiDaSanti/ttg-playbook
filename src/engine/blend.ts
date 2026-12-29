// Small math for easing between two things.

export const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n))
export const mix = (a: number, b: number, share: number) => a + (b - a) * share
// 0 up to `from`, 1 after `to`, and no corners in between.
export const ramp = (n: number, from: number, to: number) => {
  const share = clamp((n - from) / (to - from))
  return share * share * (3 - 2 * share)
}
