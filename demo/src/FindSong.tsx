import { useEffect, useRef, useState } from 'react'
import { Search, X, ArrowUpRight, LoaderCircle, Disc3, CheckCircle2 } from 'lucide-react'
import './finder.css'

type Track = { artist: string; title: string; url?: string; isrc: string }
type Listing = {
  reason?: 'different'
  url?: string
  match?: 'code' | 'names'
  artist?: string
  album?: string
  duration?: number
  price?: { amount: number; currency: string }
  minimum?: boolean
  custom?: boolean
}
type Result = { track: Track; itunes: Listing | null; bandcamp: Listing | null }
type Answer = Result & { unresolved?: boolean; error?: string }

function spotifyId(raw: string) {
  const link = raw.trim()
  const uri = /^spotify:track:([a-zA-Z0-9]{22})$/.exec(link)
  if (uri) return uri[1]
  try {
    const u = new URL(link)
    if (u.origin !== 'https://open.spotify.com' || u.username || u.password) return
    return /^\/(?:intl-[a-zA-Z-]+\/)?track\/([a-zA-Z0-9]{22})\/?$/.exec(u.pathname)?.[1]
  } catch {
    return
  }
}

function Offer({
  track,
  store,
  listing,
  reference,
}: {
  track: Track
  store: 'Bandcamp' | 'iTunes'
  listing: Listing | null
  reference?: Listing | null
}) {
  const band = store === 'Bandcamp'
  const q = encodeURIComponent(track.artist + ' ' + track.title)
  const search = band
    ? 'https://bandcamp.com/search?item_type=t&q=' + q
    : 'https://itunes.apple.com/us/search?term=' + q
  const direct = !!listing?.url
  const code = direct && listing?.match === 'code'
  const amount = listing?.price
  const price = amount
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: amount.currency }).format(
        amount.amount,
      )
    : null
  const duration = listing?.duration
  const durationDiffers = duration && reference?.duration && Math.abs(duration - reference.duration) > 3
  const reason =
    listing?.reason === 'different'
      ? 'Different version or artist. Check the search results.'
      : listing === null
        ? 'Listing unavailable. Check the store directly.'
        : 'No verified listing. Try a store search.'
  return (
    <section className="offer">
      <div className="offer-heading">
        <strong>{band ? 'Bandcamp' : 'iTunes Store · US'}</strong>
        {direct && (
          <span>
            {price
              ? price + (listing?.minimum ? ' minimum' : '')
              : listing?.custom
                ? 'Name your price'
                : 'Check store price'}
          </span>
        )}
      </div>
      {direct && (
        <div className="offer-album">
          {listing?.artist && listing.artist !== track.artist && <>Credited to {listing.artist} · </>}
          {listing?.album}
          {duration
            ? ' · ' + Math.floor(duration / 60) + ':' + String(duration % 60).padStart(2, '0')
            : ''}
        </div>
      )}
      <div className="offer-actions">
        <div className={code ? 'code-match' : ''}>
          {durationDiffers ? (
            'Length differs from iTunes. Check the version.'
          ) : code ? (
            <>
              <CheckCircle2 size={16} />
              Matching ISRC
            </>
          ) : direct ? (
            'Artist and title match. Verify the version.'
          ) : (
            reason
          )}
        </div>
        <a href={direct ? listing?.url : search} target="_blank" rel="noopener noreferrer">
          {direct ? 'Open ' : 'Search '}
          {store}
          <ArrowUpRight size={16} />
        </a>
      </div>
    </section>
  )
}

export function FindSong({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const controller = useRef<AbortController | null>(null)
  const [link, setLink] = useState('')
  const [artist, setArtist] = useState('')
  const [title, setTitle] = useState('')
  const [manual, setManual] = useState(false)
  const [checkUrl, setCheckUrl] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'search' | 'check' | null>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => {
      controller.current?.abort()
      el.close()
    }
  }, [])
  function clear() {
    setError('')
    setResult(null)
    setCheckUrl('')
  }
  async function run(check = false) {
    if (busy) return
    setError('')
    const id = spotifyId(link)
    if (!check && !manual && !id) {
      setError(
        'Use a full open.spotify.com/track/ link. For a short link, open it and copy the full track address.',
      )
      return
    }
    const data =
      check && result
        ? {
            listing: checkUrl.trim(),
            artist: result.track.artist,
            title: result.track.title,
            isrc: result.track.isrc,
          }
        : manual
          ? { artist: artist.trim(), title: title.trim() }
          : { id }
    if (!check) clear()
    setBusy(check ? 'check' : 'search')
    const task = (controller.current = new AbortController())
    const timer = setTimeout(() => task.abort(), 38000)
    try {
      const response = await fetch('/api/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Pocket-Lookup': '1' },
        body: JSON.stringify(data),
        signal: task.signal,
        cache: 'no-store',
      })
      if (response.status === 429) throw Error('Another search is running. Please retry shortly.')
      if (response.status === 501 || response.status === 404)
        throw Error('Restart Pocket with the Mac launcher to enable store searches.')
      const answer: Answer = await response.json()
      if (!response.ok) throw Error(answer.error || 'Could not check the stores. Please try again.')
      if (answer.unresolved) {
        setManual(true)
        setError(
          'Could not identify that Spotify link. Check your connection or enter the artist and song below.',
        )
      } else if (check && result) {
        if (!answer.bandcamp?.url)
          setError(
            answer.bandcamp?.reason === 'different'
              ? 'That page doesn’t match this artist, title or recording code.'
              : 'Could not verify this Bandcamp track. Check the listing in your browser.',
          )
        else {
          setResult({ ...result, bandcamp: answer.bandcamp })
          setCheckUrl('')
        }
      } else setResult(answer)
    } catch (err) {
      setError(
        task.signal.aborted
          ? 'Search timed out. Please try again.'
          : err instanceof TypeError
            ? 'Could not reach Pocket. Check the local launcher.'
            : (err as Error).message,
      )
    } finally {
      clearTimeout(timer)
      setBusy(null)
    }
  }
  return (
    <dialog
      ref={dialog}
      className="finder"
      aria-labelledby="find-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="finder-body">
        <div className="find-heading">
          <h2 id="find-title">Find a song</h2>
          <button title="Close song search" onClick={close}>
            <X />
          </button>
        </div>
        <p>Compare download prices for the recording you want to practice.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void run()
          }}
        >
          <div className="find-query">
            {manual ? (
              <>
                <input
                  autoFocus
                  aria-label="Artist"
                  placeholder="Artist"
                  maxLength={150}
                  required
                  disabled={!!busy}
                  value={artist}
                  onChange={(ev) => {
                    setArtist(ev.target.value)
                    clear()
                  }}
                />
                <input
                  aria-label="Song title"
                  placeholder="Song title"
                  maxLength={180}
                  required
                  disabled={!!busy}
                  value={title}
                  onChange={(ev) => {
                    setTitle(ev.target.value)
                    clear()
                  }}
                />
              </>
            ) : (
              <input
                autoFocus
                aria-label="Spotify track link"
                placeholder="Paste a Spotify track link"
                autoComplete="off"
                spellCheck={false}
                required
                disabled={!!busy}
                value={link}
                onChange={(ev) => {
                  setLink(ev.target.value)
                  clear()
                }}
              />
            )}
            <button disabled={!!busy} className="primary">
              {busy === 'search' ? <LoaderCircle className="spin" /> : <Search />} Search
            </button>
          </div>
          <button
            type="button"
            disabled={!!busy}
            className="switch-query"
            onClick={() => {
              clear()
              setManual(!manual)
            }}
          >
            {manual ? 'Use Spotify link' : 'Search by artist and title'}
          </button>
        </form>
        {busy === 'search' && (
          <div role="status" className="finding">
            Checking public listings…
          </div>
        )}
        {result && (
          <>
            <div className="found-track" aria-live="polite">
              <Disc3 size={36} />
              <div>
                <h3>{result.track.title}</h3>
                <span>{result.track.artist}</span>
              </div>
              {result.track.url && (
                <a href={result.track.url} target="_blank" rel="noopener noreferrer">
                  Spotify <ArrowUpRight size={15} />
                </a>
              )}
            </div>
            {result.track.isrc && (
              <div className="recording-code">Recording code (ISRC) · {result.track.isrc}</div>
            )}
            <Offer track={result.track} store="iTunes" listing={result.itunes} />
            <Offer
              track={result.track}
              store="Bandcamp"
              listing={result.bandcamp}
              reference={result.itunes}
            />
            <details className="check-link" open={!!result.bandcamp?.url ? undefined : true}>
              <summary>Check a Bandcamp track page</summary>
              <form
                className="find-query"
                onSubmit={(e) => {
                  e.preventDefault()
                  void run(true)
                }}
              >
                <input
                  placeholder="Paste a Bandcamp track URL"
                  aria-label="Bandcamp track URL"
                  required
                  autoComplete="off"
                  value={checkUrl}
                  disabled={!!busy}
                  onChange={(e) => {
                    setCheckUrl(e.target.value)
                    setError('')
                  }}
                />
                <button disabled={!!busy}>
                  {busy === 'check' ? <LoaderCircle className="spin" /> : null}Check
                </button>
              </form>
            </details>
            <p className="store-note">
              Confirm the version and final price in the store. If Apple opens Music, choose iTunes Store
              in search to buy the track.
            </p>
          </>
        )}
        {error && (
          <div role="alert" className="find-error">
            {error}
          </div>
        )}
        <div className="privacy">
          Search sends the public track link to BridgeBeats and looks up metadata on Apple, MusicBrainz
          and Bandcamp. Check requests the Bandcamp listing. Audio and practice history stay on this Mac.
        </div>
      </div>
    </dialog>
  )
}
