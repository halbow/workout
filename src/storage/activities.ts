import { createStore, del, entries, set } from 'idb-keyval'
import type { Activity } from '../activity'

const store = createStore('erg-player-activities', 'activities')

/** Older rides are deleted past this; they should have been exported by then. */
export const MAX_ACTIVITIES = 20

/** Newest first. */
export async function listActivities(): Promise<Activity[]> {
  const all = await entries<string, Activity>(store)
  return all.map(([, a]) => a).sort((a, b) => b.startedAt - a.startedAt)
}

export async function saveActivity(activity: Activity): Promise<void> {
  await set(activity.id, activity, store)
  const old = (await listActivities()).slice(MAX_ACTIVITIES)
  for (const a of old) await del(a.id, store)
}
