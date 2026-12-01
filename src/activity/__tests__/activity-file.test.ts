import { Decoder, Stream } from '@garmin/fitsdk'
import { describe, expect, it } from 'vitest'
import { activityFileName, encodeActivity } from '../fit/activity-file'
import { fitTime } from '../fit/writer'
import type { Activity, ActivitySample } from '../types'

const T0 = Date.UTC(2026, 9, 1, 8, 0, 0)
const s = (sec: number) => T0 + sec * 1000

/** 0–20 s at 100 W then 200 W (lap at 10 s), paused from 20 s to 30 s, 30–40 s at 200 W. */
function fixture(): Activity {
  const samples: ActivitySample[] = []
  let distance = 0
  for (const [from, to] of [
    [0, 20],
    [30, 40],
  ] as const) {
    for (let t = from; t <= to; t++) {
      if (t > from) distance += 10
      samples.push({
        time: s(t),
        power: t < 10 ? 100 : 200,
        cadence: 90,
        speed: 36,
        heartRate: t < 10 ? 120 : 150,
        distance,
      })
    }
  }
  return {
    id: 'a',
    workoutName: 'The Gorby',
    outcome: 'finished',
    startedAt: s(0),
    endedAt: s(40),
    running: [
      { start: s(0), end: s(20) },
      { start: s(30), end: s(40) },
    ],
    laps: [
      { segmentIndex: 0, start: s(0), end: s(10) },
      { segmentIndex: 1, start: s(10), end: s(40) },
    ],
    samples,
  }
}

function decode(bytes: Uint8Array) {
  const decoder = new Decoder(Stream.fromByteArray(bytes))
  expect(decoder.checkIntegrity()).toBe(true)
  const { messages, errors } = decoder.read()
  expect(errors).toEqual([])
  return messages as Required<typeof messages>
}

describe('encodeActivity', () => {
  it('writes a valid indoor cycling activity', () => {
    const m = decode(encodeActivity(fixture()))

    expect(m.fileIdMesgs[0]).toMatchObject({ type: 'activity', manufacturer: 'development' })
    expect(m.sessionMesgs).toHaveLength(1)
    expect(m.sessionMesgs[0]).toMatchObject({
      sport: 'cycling',
      subSport: 'indoorCycling',
      startTime: new Date(s(0)),
      totalElapsedTime: 40,
      totalTimerTime: 30,
      totalDistance: 300,
      maxPower: 200,
      avgCadence: 90,
      maxHeartRate: 150,
      numLaps: 2,
    })
    expect(m.activityMesgs[0]).toMatchObject({ numSessions: 1, totalTimerTime: 30 })
  })

  it('writes one record per sample', () => {
    const m = decode(encodeActivity(fixture()))
    expect(m.recordMesgs).toHaveLength(32)
    expect(m.recordMesgs[12]).toMatchObject({
      timestamp: new Date(s(12)),
      power: 200,
      cadence: 90,
      heartRate: 150,
      speed: 10,
      distance: 120,
    })
  })

  it('marks pauses with timer events', () => {
    const m = decode(encodeActivity(fixture()))
    expect(m.eventMesgs.map((e) => [e.eventType, e.timestamp])).toEqual([
      ['start', new Date(s(0))],
      ['stopAll', new Date(s(20))],
      ['start', new Date(s(30))],
      ['stopAll', new Date(s(40))],
    ])
  })

  it('writes one lap per segment, pauses left out of timer time', () => {
    const m = decode(encodeActivity(fixture()))
    expect(
      m.lapMesgs.map((l) => [l.totalElapsedTime, l.totalTimerTime, l.totalDistance, l.avgPower]),
    ).toEqual([
      [10, 10, 100, 100],
      [30, 20, 200, 200],
    ])
    // 20 s at 200 W.
    expect(m.lapMesgs[1]).toMatchObject({ totalWork: 4000, totalCalories: 4 })
  })

  it('leaves missing values out', () => {
    const activity = fixture()
    for (const sample of activity.samples) sample.heartRate = undefined
    const m = decode(encodeActivity(activity))
    expect(m.recordMesgs[0]).not.toHaveProperty('heartRate')
    expect(m.sessionMesgs[0]).not.toHaveProperty('avgHeartRate')
  })
})

describe('fitTime', () => {
  it('counts seconds from 1989-12-31', () => {
    expect(fitTime(Date.UTC(1989, 11, 31))).toBe(0)
    expect(fitTime(Date.UTC(1990, 0, 1))).toBe(86_400)
  })
})

describe('activityFileName', () => {
  it('names the file after the start time and workout', () => {
    const name = activityFileName({ ...fixture(), workoutName: 'Sweet Spot #2' })
    expect(name).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}_sweet-spot-2\.fit$/)
  })
})
