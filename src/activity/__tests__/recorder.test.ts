import { describe, expect, it } from 'vitest'
import type { RunnerSnapshot } from '../../runner'
import { ActivityRecorder, type RunnerSource } from '../recorder'
import type { Activity } from '../types'

const T0 = Date.UTC(2026, 9, 1, 8, 0, 0)

/** Stands in for the runner: tests set the snapshot and publish it at a given time. */
function fakeRunner() {
  let time = T0
  let snapshot: RunnerSnapshot = {
    state: 'idle',
    elapsed: 0,
    remaining: 60,
    total: 60,
    segmentIndex: 0,
    segmentElapsed: 0,
    segmentRemaining: 10,
    live: { timestamp: 0 },
  }
  const listeners = new Set<() => void>()
  const source: RunnerSource = {
    subscribe: (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getSnapshot: () => snapshot,
  }
  return {
    source,
    now: () => time,
    /** Publishes `patch` at `ms` after T0. */
    at(ms: number, patch: Partial<RunnerSnapshot>) {
      time = T0 + ms
      snapshot = { ...snapshot, ...patch }
      for (const l of listeners) l()
    },
  }
}

function record() {
  const runner = fakeRunner()
  const recorder = new ActivityRecorder(runner.source, 'The Gorby', runner.now)
  const ended: Activity[] = []
  recorder.attach((a) => ended.push(a))
  return { runner, ended }
}

const live = (power: number, speed = 36) => ({ power, cadence: 90, speed, timestamp: 0 })

describe('ActivityRecorder', () => {
  it('samples once per second while running', () => {
    const { runner, ended } = record()
    for (let ms = 0; ms <= 3000; ms += 250) {
      runner.at(ms, { state: 'running', live: live(200), targetPower: 200 })
    }
    runner.at(3000, { state: 'finished' })

    const [activity] = ended
    expect(activity?.samples.map((s) => s.time - T0)).toEqual([0, 1000, 2000, 3000])
    expect(activity?.samples[1]).toMatchObject({ power: 200, cadence: 90, targetPower: 200 })
    // 36 km/h is 10 m/s.
    expect(activity?.samples.map((s) => s.distance)).toEqual([0, 10, 20, 30])
    expect(activity).toMatchObject({
      workoutName: 'The Gorby',
      outcome: 'finished',
      startedAt: T0,
      endedAt: T0 + 3000,
    })
  })

  it('records pauses and adds no distance across them', () => {
    const { runner, ended } = record()
    runner.at(0, { state: 'running', live: live(200) })
    runner.at(1000, { state: 'running' })
    runner.at(1500, { state: 'paused' })
    runner.at(3000, { state: 'paused' })
    runner.at(10_000, { state: 'running' })
    runner.at(11_000, { state: 'running' })
    runner.at(11_000, { state: 'stopped' })

    const [activity] = ended
    expect(activity?.running.map((r) => [r.start - T0, r.end - T0])).toEqual([
      [0, 1500],
      [10_000, 11_000],
    ])
    expect(activity?.samples.map((s) => [s.time - T0, s.distance])).toEqual([
      [0, 0],
      [1000, 10],
      [10_000, 10],
      [11_000, 20],
    ])
    expect(activity?.outcome).toBe('stopped')
  })

  it('makes one lap per segment', () => {
    const { runner, ended } = record()
    runner.at(0, { state: 'running', segmentIndex: 0 })
    runner.at(10_000, { state: 'running', segmentIndex: 1 })
    runner.at(15_000, { state: 'running', segmentIndex: 1 })
    runner.at(15_000, { state: 'finished', segmentIndex: 2 })

    expect(ended[0]?.laps.map((l) => [l.segmentIndex, l.start - T0, l.end - T0])).toEqual([
      [0, 0, 10_000],
      [1, 10_000, 15_000],
    ])
  })

  it('ends once, and not at all when the workout never started', () => {
    const { runner, ended } = record()
    runner.at(0, { state: 'waiting' })
    runner.at(1000, { state: 'idle' })
    expect(ended).toEqual([])

    runner.at(2000, { state: 'running' })
    runner.at(3000, { state: 'stopped' })
    runner.at(4000, { state: 'stopped' })
    expect(ended).toHaveLength(1)
  })
})
