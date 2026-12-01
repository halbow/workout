import type { ActivitySample, TimeSpan } from './types'

/** Totals over a time span, for a lap or the whole ride. */
export interface ActivitySummary extends TimeSpan {
  /** Seconds, pauses included. */
  elapsedTime: number
  /** Seconds the workout clock ran. */
  timerTime: number
  /** Meters. */
  distance: number
  /** Joules. */
  work: number
  /** kcal. */
  calories: number
  /** Watts, zeros included. */
  avgPower?: number
  maxPower?: number
  /** RPM, zeros (coasting) left out. */
  avgCadence?: number
  maxCadence?: number
  avgHeartRate?: number
  maxHeartRate?: number
  /** m/s. */
  avgSpeed?: number
  maxSpeed?: number
}

export function summarize(
  samples: ActivitySample[],
  span: TimeSpan,
  running: TimeSpan[],
): ActivitySummary {
  // A sample taken at a lap change belongs to the next lap. The last one has no next lap.
  const last = samples.at(-1)
  const inSpan = samples.filter(
    (s) => s.time >= span.start && (s.time < span.end || (s === last && s.time <= span.end)),
  )
  const distanceAt = (time: number) => samples.filter((s) => s.time <= time).at(-1)?.distance ?? 0
  const timerTime =
    running.reduce(
      (sum, r) => sum + Math.max(0, Math.min(r.end, span.end) - Math.max(r.start, span.start)),
      0,
    ) / 1000
  const distance = distanceAt(span.end) - distanceAt(span.start)
  const power = values(inSpan, (s) => s.power)
  const avgPower = average(power)
  const maxSpeed = max(values(inSpan, (s) => s.speed))
  // Pedalling at a steady efficiency of about 24%, 1 kJ of work burns about 1 kcal.
  const work = (avgPower ?? 0) * timerTime
  return {
    start: span.start,
    end: span.end,
    elapsedTime: (span.end - span.start) / 1000,
    timerTime,
    distance,
    work,
    calories: work / 1000,
    avgPower,
    maxPower: max(power),
    avgCadence: average(values(inSpan, (s) => s.cadence).filter((c) => c > 0)),
    maxCadence: max(values(inSpan, (s) => s.cadence)),
    avgHeartRate: average(values(inSpan, (s) => s.heartRate)),
    maxHeartRate: max(values(inSpan, (s) => s.heartRate)),
    avgSpeed: distance > 0 && timerTime > 0 ? distance / timerTime : undefined,
    maxSpeed: maxSpeed !== undefined ? maxSpeed / 3.6 : undefined,
  }
}

function values(samples: ActivitySample[], pick: (s: ActivitySample) => number | undefined) {
  return samples.map(pick).filter((v) => v !== undefined)
}

function average(xs: number[]) {
  return xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined
}

function max(xs: number[]) {
  return xs.length > 0 ? Math.max(...xs) : undefined
}
