import { useEffect, useRef, useState } from 'react'
import { PageHero } from '../PageHero'
import { renderSignIn, signOut, useSession } from '../auth'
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

  return (
    <div className="login">
      <PageHero title={[session ? 'Your account' : 'Log in']} photos={[22]}
        lede={session ? <><strong>{session.user.name}</strong><br />{session.user.email}</> : 'Use your Google account to log in to URJA.'}>
        {session
          ? <div className="login__actions"><button type="button" className="btn btn--ghost" onClick={signOut}>Log out</button></div>
          : <GoogleLogin />}
      </PageHero>
    </div>
  )
}
