# URJA 2027 · The Evolution of Indian Sports

Website for URJA, the annual sports festival of Thapar Institute of Engineering & Technology, Patiala.

- `/` is the home page: an animated URJA loader, then a 3D journey through four eras of Indian sport (React Three Fiber),
  then the match desk, predictions, the fest stamp card and the record.
- `/events`, `/gallery`, `/team`, `/faq`, `/contact` and `/register` are lightweight inner pages with no 3D.

## Develop

```sh
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # node tests
npm run build      # typecheck + production build into dist/
npm run deploy     # build + deploy to Cloudflare (urja.athrv.dev)
```

URJA 2027 dates, fees, fixtures and team are to be announced. The interactive features use sample data, and nothing is
submitted to a server. Photo credits and licences are listed in the site footer.
