let token = ''
export async function request(action: string, file?: File, data?: object) {
  const headers: Record<string, string> = { 'X-Pocket-Local': '1' }
  if (!token) {
    const r = await fetch('/api/session', { method: 'POST', headers })
    if (!r.ok) throw Error('Restart the Pocket launcher to enable the local library.')
    token = (await r.json()).token
  }
  headers['X-Pocket-Session'] = token
  if (file) headers['X-Pocket-Name'] = encodeURIComponent(file.name)
  if (data) headers['Content-Type'] = 'application/json'
  const json = data && JSON.stringify(data)
  const res = await fetch('/api/' + action, {
    method: 'POST', headers, body: json ?? file,
    keepalive: !!json && json.length < 16000,
  })
  if (!res.ok) {
    if (res.status === 403) token = ''
    const info = await res.json().catch(() => ({}))
    throw Error(info.error || 'Local library unavailable. Check the launcher and try again.')
  }
  return res
}
