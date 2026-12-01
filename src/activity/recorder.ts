import type { RunnerSnapshot } from '../runner'
import type { Activity, ActivityLap, ActivitySample, TimeSpan } from './types'

/** The part of `WorkoutRunner` the recorder reads. */
export interface RunnerSource {
  subscribe(listener: () => void): () => void
  getSnapshot(): RunnerSnapshot
}

/**
 * Records a ride from the runner's snapshots: one sample per second while the workout clock runs,
 * one lap per segment, and the pauses. The runner publishes several times a second, so there is no
 * timer of its own.
 */
export class ActivityRecorder {
  private readonly running: TimeSpan[] = []
  private readonly laps: ActivityLap[] = []
  private readonly samples: ActivitySample[] = []
  private span?: TimeSpan
  private lap?: ActivityLap
  private distance = 0
  private result?: Activity

  constructor(
    private readonly runner: RunnerSource,
    private readonly workoutName: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Starts recording. `onEnd` gets the activity once the workout finishes or is stopped. */
  attach(onEnd: (activity: Activity) => void): () => void {
    return this.runner.subscribe(() => {
      if (this.result) return
      this.update(this.runner.getSnapshot())
      if (this.result) onEnd(this.result)
    })
  }

  private update(s: RunnerSnapshot) {
    const now = this.now()
    if (s.state === 'running') {
      if (!this.span) {
        this.span = { start: now, end: now }
        this.running.push(this.span)
      }
      this.span.end = now
      if (s.segmentIndex !== this.lap?.segmentIndex) {
        if (this.lap) this.lap.end = now
        this.lap = { start: now, end: now, segmentIndex: s.segmentIndex }
        this.laps.push(this.lap)
      }
      this.lap.end = now
      this.sample(s, now)
      return
    }
    if (this.span) {
      this.span.end = now
      if (this.lap) this.lap.end = now
      this.span = undefined
    }
    if ((s.state === 'finished' || s.state === 'stopped') && this.running.length > 0) {
      this.result = {
        id: crypto.randomUUID(),
        workoutName: this.workoutName,
        outcome: s.state,
        startedAt: this.running[0]!.start,
        endedAt: now,
        running: this.running,
        laps: this.laps,
        samples: this.samples,
      }
    }
  }

  /** At most one sample per wall-clock second. */
  private sample(s: RunnerSnapshot, now: number) {
    const last = this.samples.at(-1)
    if (last && Math.floor(last.time / 1000) === Math.floor(now / 1000)) return
    // No distance across a pause: the first sample after it starts from the resume.
    const since = last && last.time >= this.span!.start ? last.time : this.span!.start
    this.distance += ((s.live.speed ?? 0) / 3.6) * ((now - since) / 1000)
    this.samples.push({
      time: now,
      power: s.live.power,
      cadence: s.live.cadence,
      speed: s.live.speed,
      heartRate: s.live.heartRate,
      targetPower: s.targetPower,
      distance: this.distance,
    })
  }
}
