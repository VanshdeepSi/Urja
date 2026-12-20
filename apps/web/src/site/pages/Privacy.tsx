// Privacy policy (required for Google sign-in). Plain, specific, and true to what the API actually stores.
import { PageHero } from '../PageHero'
import { FEST } from '../data'

const UPDATED = '20 December 2026'
export default function Privacy() {
  return (
    <>
      <PageHero title={['Privacy']} photos={[12]} lede={<>How URJA 2027 handles your information. Last updated {UPDATED}.</>} />
      <section className="sect">
        <div className="wrap pv-doc">
          <h2>Who we are</h2>
          <p>URJA is the annual sports festival of {FEST.host}, {FEST.city}, run by its student organising team. This policy covers this website and the URJA app.</p>
          <h2>What we collect</h2>
          <ul>
            <li><b>Your Google account basics</b> when you choose “Sign in with Google”: your name, email address and profile photo. We never see your Google password.</li>
            <li><b>What you do on URJA</b>: the sports you register for (and team members you list), your match predictions, points, venue check-ins and any goodies you collect.</li>
            <li><b>Messages</b> you send through the contact page: your name, email and message.</li>
          </ul>
          <p>We don’t use advertising trackers and we don’t sell or rent your information.</p>
          <h2>Why we use it</h2>
          <ul>
            <li>To run the festival: registrations, fixtures, check-ins at the venue, points, the leaderboard and goodies.</li>
            <li>To recognise Thapar students, whose @thapar.edu address marks them automatically.</li>
            <li>To answer your messages and send festival updates you’d expect, such as registration confirmations.</li>
          </ul>
          <h2>Where it is kept</h2>
          <p>Your data is stored on Cloudflare’s infrastructure, which runs this site and its servers. It is shared with the URJA organising team only as needed to run events. Leaderboards show a display name, college and points, never your email.</p>
          <h2>How long we keep it</h2>
          <p>We keep your information for URJA 2027 and archive or delete it after the festival, unless a record is needed for results or certificates.</p>
          <h2>Your choices</h2>
          <ul>
            <li>You can browse scores, streams, rankings and goodies without signing in.</li>
            <li>Ask us to see, correct or delete your data at any time through the <a href="/contact">contact page</a>, and we will do it.</li>
            <li>You can remove URJA’s access from your Google account at any time under Google Account → Security → Third-party connections.</li>
          </ul>
          <h2>Changes</h2>
          <p>If this policy changes, we will update the date above and tell signed-in users about significant changes.</p>
        </div>
      </section>
    </>
  )
}
