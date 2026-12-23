import { intro } from './intro'

const path = location.pathname.replace(/\/$/, '')
if (!path || path === '/journey' || path === '/campus') {
  void import('./Home').catch(error=>{
    intro.fail()
    throw error
  })
} else {
  void import('./Site')
}
