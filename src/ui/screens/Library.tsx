import type { SavedWorkout } from '../../storage/workouts'
import { formatDuration, totalDuration } from '../../workout'
import { TrashIcon } from '../components/TrashIcon'

interface Props {
  workouts: SavedWorkout[]
  onCreate: () => void
  onOpen: (id: string) => void
  onDelete: (id: string) => void
}

export function Library({ workouts, onCreate, onOpen, onDelete }: Props) {
  return (
    <section className="screen library">
      <h1>Workouts</h1>

      <button className="dropzone create" onClick={onCreate}>
        <strong>Create a workout</strong>
      </button>

      {workouts.length === 0 && (
        <p className="muted">No workouts yet. Default workouts can be shown again in settings.</p>
      )}
      <ul className="workout-list">
        {workouts.map(({ id, workout, isDefault }) => (
          <li key={id} className="workout-item">
            <button className="workout-open" onClick={() => onOpen(id)}>
              <span className="workout-name">{workout.name}</span>
              <span className="workout-meta">
                {formatDuration(totalDuration(workout))} · {workout.segments.length} steps
                {workout.author ? ` · ${workout.author}` : ''}
              </span>
            </button>
            {isDefault && <span className="badge">default</span>}
            {!isDefault && (
              <button
                className="btn btn-ghost"
                aria-label={`Delete ${workout.name}`}
                onClick={() => {
                  if (confirm(`Delete "${workout.name}"?`)) onDelete(id)
                }}
              >
                <TrashIcon />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
