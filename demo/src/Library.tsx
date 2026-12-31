import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Disc3, Upload, X, ChevronRight } from 'lucide-react'
import { song as exercise } from './exercise.ts'
import { practiceRequest } from './practice.ts'
import { request, openProject, type Library, type Session, type Item } from './projects.ts'
import type { Prefs } from './model.ts'
import './library.css'

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} className="finder library" onCancel={close}>
      <div className="find-heading">
        <h2>{title}</h2>
        <button title="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function Songs({
  active,
  select,
  close,
}: {
  active: string
  select: (s: Session) => void
  close: () => void
}) {
  const [list, set] = useState<Library>({ items: [], job: {} })
  const [error, fail] = useState('')
  const [loading, wait] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  const [backups, showBackups] = useState<(Item & { backup: string })[]>()
  const [chosen, chooseBackup] = useState('')
  const current = list.items.find(item => item.id === active)
  const job = list.job
  const busy = !!job.stage && !job.id
  useEffect(() => {
    let timer = 0
    alive.current = true
    const poll = async () => {
      try {
        const data = await (await request('library')).json()
        if (alive.current) set(data)
      } catch (e) {
        fail((e as Error).message)
      }
      if (alive.current) timer = window.setTimeout(poll, 1500)
    }
    void poll()
    return () => {
      alive.current = false
      clearTimeout(timer)
    }
  }, [])
  async function run(task: () => Promise<void>, label: string) {
    fail('')
    wait(label)
    try {
      await task()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait('')
    }
  }
  function choose(id: string) {
    if (id === active) return close()
    void run(async () => {
      const session = await openProject(id)
      if (alive.current) select(session)
    }, 'Loading stereo stems…')
  }
  if (backups) return (
    <Modal title="Project backups" close={close}>
      <p><strong>{current?.title}</strong></p>
      <p>Restore a backup as a separate project. Your current arrangement stays in the library.</p>
      <label className="backup-picker">Saved versions on this Mac
        <select value={chosen} onChange={ev => chooseBackup(ev.target.value)}>
          {backups.map(b => <option key={b.backup} value={b.backup}>
            {b.backup === 'initial' ? 'First save · ' : b.backup === 'settings' ? 'Prior settings · ' : ''}
            {new Date(b.savedAt!).toLocaleString()} · {b.changes} note changes
          </option>)}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="pop-actions">
        <button disabled={!!loading} onClick={() => showBackups(undefined)}>Back to library</button>
        <button className="primary" disabled={!chosen || !!loading} onClick={() =>
          void run(async () => {
            const copy = await practiceRequest<Item>(active, { action:'restore', backup:chosen })
            const next = await openProject(copy.id)
            if (alive.current) select(next)
          }, 'Restoring…')
        }>{loading || 'Restore as copy'}</button>
      </div>
    </Modal>
  )
  return (
    <Modal title="Practice library" close={close}>
      <p>
        Choose a recording on this Mac. Pocket separates drums and suggests hits locally. You can
        close this window while it works.
      </p>
      <input
        hidden
        type="file"
        ref={ref}
        accept=".wav,.mp3,.flac,.m4a"
        onChange={(ev) => {
          const file = ev.target.files?.[0]
          ev.target.value = ''
          if (file)
            void run(async () => {
              const next = await (await request('import', file)).json()
              set((old) => ({ ...old, job: next }))
            }, 'Reading file…')
        }}
      />
      <button className="import" disabled={busy || !!loading} onClick={() => ref.current?.click()}>
        <Upload />
        Import audio
      </button>
      <small>MP3, M4A, WAV or FLAC · up to 10 min and 160 MB</small>
      {loading && <p role="status">{loading}</p>}
      {busy && (
        <div className="job" role="status">
          {job.stage} · {job.percent}%
          <button
            onClick={() =>
              void run(async () => {
                await request('cancel')
              }, 'Stopping…')
            }
          >
            Cancel
          </button>
          <progress value={job.percent} max="100" />
        </div>
      )}
      {(error || job.error) && <p role="alert">{error || job.error}</p>}
      <div className="songs">
        {([...list.items, exercise] as Item[]).map((item) => (
          <button key={item.id} disabled={!!loading} onClick={() => choose(item.id)}>
            <Disc3 />
            <span>
              <strong>{item.title}</strong>
              <small>
                {item.id === exercise.id ? 'Original exercise' : item.savedAt
                  ? 'Saved on Mac · ' + item.changes + ' note changes' : 'Drums + backing · Suggested hits'}{' '}
                · {Math.floor(item.duration / 60)}:
                {String(Math.floor(item.duration % 60)).padStart(2, '0')}
              </small>
            </span>
            {active === item.id ? 'Open' : <ChevronRight />}
          </button>
        ))}
      </div>
      {current?.savedAt && <button className="backups" disabled={!!loading} onClick={() =>
        void run(async () => {
          const list = await practiceRequest<(Item & { backup: string })[]>(active, { action:'history' })
          chooseBackup(list[0]?.backup ?? '')
          showBackups(list)
        }, 'Reading backups…')}>View backups for this project</button>}
    </Modal>
  )
}

export function Mixer({
  p,
  update,
  close,
}: {
  p: Prefs
  update: (d: Partial<Prefs>) => void
  close: () => void
}) {
  const d = p.drums ?? 1,
    b = p.backing ?? 1
  return (
    <div className="popover mixer">
      <div className="pop-title">
        Stem mix
        <button title="Close" onClick={close}>
          <X />
        </button>
      </div>
      <div className="tabs">
        {['Full mix', 'Drums only', 'Drumless'].map((label, i) => {
          const drums = i === 2 ? 0 : 1,
            backing = i === 1 ? 0 : 1
          return (
            <button
              key={label}
              aria-pressed={d === drums && b === backing}
              onClick={() => update({ drums, backing })}
            >
              {label}
            </button>
          )
        })}
      </div>
      {(['drums', 'backing'] as const).map((k, i) => (
        <label key={k}>
          {i ? 'Backing' : 'Drums'}
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            value={p[k] ?? 1}
            style={{ '--fill': 100 * (p[k] ?? 1) + '%' } as React.CSSProperties}
            onChange={(e) => update({ [k]: +e.target.value })}
          />
          {Math.round(100 * (p[k] ?? 1))}%
        </label>
      ))}
    </div>
  )
}
