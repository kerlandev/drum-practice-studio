import { request } from './local.ts'
import type { Edits, Manifest } from './projects.ts'
import type { Prefs, SongSection } from './model.ts'

type State = { edits: Edits; prefs?: Prefs; sections?: SongSection[] }
type Document = { id: string; source: Manifest; title: string; revision: string; state: State }
type Change = { state: State; base: string; revision: string; inFlight?: string }
const pendingKey = (id: string) => 'pocket.pending.' + id

export async function practiceRequest<T>(id: string, body: object): Promise<T> {
  return (await request('practice/' + id, undefined, body)).json()
}

// The pre-file browser keys are read only. A change made by an older tab
// after migration is preserved as a separate version on the next open.
function legacyState(id: string): State | undefined {
  const read = (prefix: string) => JSON.parse(localStorage.getItem(prefix + id) ?? 'null')
  const edits = read('pocket.edits.')
  const sections = read('pocket.sections.')
  const prefs = read('pocket.v1.')
  if (!edits && !sections && !prefs) return
  return { edits: edits ?? { notes: {} }, ...(sections && { sections }), ...(prefs && { prefs }) }
}

async function fingerprint(state: State) {
  const bytes = new TextEncoder().encode(JSON.stringify(state))
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    b => b.toString(16).padStart(2, '0')).join('')
}

export async function loadPractice(id: string) {
  const key = 'pocket.migrated.' + id
  const pending = localStorage.getItem(pendingKey(id))
  const old = legacyState(id)
  const stamp = old && await fingerprint(old)
  const legacy = !pending && stamp && localStorage.getItem(key) !== stamp ? old : undefined
  const change: Change | undefined = pending ? JSON.parse(pending) : undefined
  const doc = await practiceRequest<Document>(id, {action:'open', legacy, pending:change})
  const expected = change?.state ?? legacy
  if (expected && JSON.stringify(doc.state) !== JSON.stringify(expected))
    throw Error('The saved project differs from the browser copy. Pocket kept both.')
  if (pending && localStorage.getItem(pendingKey(id)) === pending)
    localStorage.removeItem(pendingKey(id))
  if (legacy && stamp) localStorage.setItem(key, stamp)
  return { source: doc.source, title: doc.title, file: new PracticeFile(doc) }
}

// One writer per open arrangement. Cache the latest unsent snapshot before
// returning to the UI. A reload may race either side of an in-flight write.
export class PracticeFile {
  id: string
  state: State
  private revision: string
  private pending?: Change
  private sending?: string
  private listeners = new Set<() => void>()
  private status = 'Saved on Mac'
  private recovered = false

  constructor(doc: Document) {
    this.id = doc.id
    this.state = doc.state
    this.revision = doc.revision
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  snapshot = () => this.status
  private show(status: string) {
    this.status = status
    for (const listener of this.listeners) listener()
  }

  change(patch: Partial<State>) {
    const state = { ...this.state, ...patch }
    const next: Change = {
      state, base: this.revision, inFlight: this.sending, revision: crypto.randomUUID().replaceAll('-', ''),
    }
    localStorage.setItem(pendingKey(this.id), JSON.stringify(next))
    this.state = state
    this.pending = next
    this.show('Saving…')
    void this.flush()
  }

  flush = async () => {
    if (!this.pending || this.sending) return
    const change = this.pending
    this.sending = change.revision
    this.show('Saving…')
    try {
      const result = await practiceRequest<Pick<Document,'revision'|'id'>>(this.id, {
        ...change, action: 'save',
      })
      const key = pendingKey(this.id)
      const own = localStorage.getItem(key) === JSON.stringify(this.pending)
      this.revision = result.revision
      if (result.id !== this.id) {
        this.id = result.id
        this.recovered = true
        if (this.pending !== change) {
          this.pending.base = result.revision
          localStorage.setItem(pendingKey(this.id), JSON.stringify(this.pending))
        }
        if (own) localStorage.removeItem(key)
      }
      if (this.pending === change) {
        if (own) localStorage.removeItem(key)
        this.pending = undefined
        this.show(this.recovered ? 'Saved as a copy' : 'Saved on Mac')
      }
    } catch {
      this.show('Save failed')
      return
    } finally {
      this.sending = undefined
    }
    if (this.pending) void this.flush()
  }
}
