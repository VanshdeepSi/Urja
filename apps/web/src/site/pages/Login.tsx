import { useEffect, useRef, useState } from 'react'
import { PageHero } from '../PageHero'
import { canManage, localLogin, renderSignIn, signOut, useSession, type SessionUser } from '../auth'
import { useFeed } from '../feed'
import './login.css'

function GoogleLogin() {
  const slot = useRef<HTMLDivElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let active = true
    renderSignIn(slot.current!).then(
      () => { if (active) setStatus('ready') },
      () => { if (active) setStatus('error') },
    )
    return () => { active = false }
  }, [attempt])

  return (
    <div className="login__actions">
      <div ref={slot} className="login__google" />
      {status === 'loading' && <p role="status">Loading Google login…</p>}
      {status === 'error' && (
        <>
          <p role="alert">Google login couldn’t load.</p>
          <button type="button" className="btn btn--ghost" onClick={() => { setStatus('loading'); setAttempt(n => n + 1) }}>Try again</button>
        </>
      )}
    </div>
  )
}

export default function Login() {
  const session = useSession()
  const me = useFeed<{ user: SessionUser }>(session ? 'me' : null, session?.token)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const next = new URLSearchParams(location.search).get('next')
    if (!session || !next) return
    if (next === 'leaderboard') location.replace('/live#leaderboard')
    else if (['admin', 'goodies', 'predictions'].includes(next)) location.replace('/' + next)
  }, [session])

  return (
    <div className="login">
      <PageHero title={[session ? 'Your account' : 'Log in']} photos={[22]}
        lede={session ? <><strong>{session.user.name}</strong><br />{session.user.email}</> : 'Use your Google account to log in to URJA.'}>
        {session
          ? <div className="login__actions">
              {me.error && <p role="alert">{me.error} <button className="btn btn--ghost" onClick={me.retry}>Retry</button></p>}
              {canManage(me.data?.user.role) && <a className="btn btn--accent" href="/admin">Admin dashboard</a>}
              <a href="/live#leaderboard">Leaderboard</a>
              <a href="/goodies">Goodies &amp; QR pass</a>
              <button type="button" className="btn btn--ghost" onClick={signOut}>Log out</button></div>
          : <><GoogleLogin />
              {import.meta.env.DEV && <div className="login__actions">
                <p>Local development</p>
                {(['fan', 'organiser'] as const).map(role => <button key={role} className="btn btn--ghost" onClick={() => localLogin(role).catch(() => setFailed(true))}>Test as {role}</button>)}
                {failed && <p role="alert">Start the local API to use test accounts.</p>}
              </div>}
            </>}
      </PageHero>
    </div>
  )
}
