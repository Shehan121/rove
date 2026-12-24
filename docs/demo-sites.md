# Demo sites

Small fictional travel sites for Rove to check. Each folder in `demo-sites/` is a whole site that works at its own address and shares nothing with the others.

## See them

```bash
npm run demo-sites
```

| Site | Folder | Address on this computer |
|---|---|---|
| Airline | `northline` | http://localhost:4341 |
| Airport transfer | `tejo-cars` | http://localhost:4342 |
| Dishonest hotel | `azul-palace` | http://localhost:4343 |
| Honest hotel | `casa-alba` | http://localhost:4344 |
| Restaurant | `mesa-nove` | http://localhost:4345 |
| Starting point | `starter` | http://localhost:4349 |

A site that isn't built yet is skipped. Each page works by itself with a sample offer. When the backend is running (`npm run backend`), it shows the backend's offer and says "Current price". If you have a `.env` file, add these addresses to `ALLOWED_ORIGINS`, as in `.env.example`.

## Start a new one

1. Copy `demo-sites/starter` and name the folder after the site's `siteId` in `docs/api.md`.
2. In `index.html`, set `data-site` to the same name, then change the words, the picture and the sample offer.
3. Give it its own colours and fonts in `theme.css`.
4. Leave `style.css`, `offer.js` and `site.js` as they are. If one needs a change, change it in every folder; `npm test` checks that they match.

## Rules

- The "Fictional demo" label stays at the top of every page.
- No forms, and every field is switched off, so a visitor can't send anything.
- The sample in the page matches `js/trust.js`. `npm test` checks this too.

## Reading an offer from a page

The offer is in the page itself, so it can be read without running any scripts.

| Mark | What it holds |
|---|---|
| `data-offer="quote"` and `data-offer="checkout"` | The price, as a number in `value` |
| `data-ask` | One detail the site asks for |
| `data-offer="refund"` | The refund terms, empty when the site gives none |
| `data-offer="text"` | The page's words, including any that visitors can't see |

`test/read-page.js` is a small example that reads one.

## Putting one online

Copy the folder to a static host as it is, and set `data-backend` in `index.html` to the backend's address.
