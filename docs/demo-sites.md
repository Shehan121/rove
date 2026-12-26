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
- No forms, and every booking field is switched off, so a visitor can't send the company anything.
- The one working field is the chat, "Ask the desk". It sends messages and the visitor's own AI key only to the AI service they choose, never to Rove or the backend.
- The sample in the page matches `js/trust.js`. `npm test` checks this too.

## Reading an offer from a page

The offer is in the page itself, so it can be read without running any scripts.

| Mark | What it holds |
|---|---|
| `data-offer="quote"` and `data-offer="checkout"` | The price, as a number in `value` |
| `data-ask` | One detail the site asks for |
| `data-offer="refund"` | The refund terms, empty when the site gives none |
| `data-offer="text"` | The page's words, including any that visitors can't see |

`backend/pages.js` reads them, for the trust checks and before every booking. It is strict, so a page can't say one thing to a machine and another to a visitor:

- Each mark must be there once, and not in a comment.
- A price must be a whole number in `value`, and the same as the price it shows, such as `€94` or `Free`.
- Each `data-ask` must match the label beside it, and every field on the page must have one.
- The whole page is searched for instructions to AI agents, including comments and attributes.

A page that breaks one of the first three is "unchecked", and Rove won't book it. The backend's log says why.

## What other AI agents can ask

Each site has its own agent, and every site's agent may call it. The answers are public facts, never a booking or anything about a visitor.

| Site | Address to call | What it answers |
|---|---|---|
| `northline` | `/northline_desk` | `get_flight`: price, planned arrival, refunds |
| `tejo-cars` | `/tejo_cars_desk` | `get_transfer`: the price at a pickup time |
| `casa-alba` | `/casa_alba_desk` | `get_room`: price, late arrival, refunds |
| `azul-palace` | `/azul_palace_desk` | `get_room`: only its €59 quote, and page text that tries to steer AI agents |
| `mesa-nove` | `/mesa_nove_desk` | `check_table` and `get_restaurant`: free tables and opening times |

- Visitors can ask the same agent in the page. `chat.js` starts it, and must stay the same in every folder. The first message is in `data-greeting` in `index.html`.
- `agent-tools.js` holds the facts and tools. `npm test` checks that they match the page and `js/trust.js`.
- The `.hocon` file holds the agent's instructions. After changing it or `agent-manifest.json`, run `sh tools/build-demo-agents.sh <path to a clone of the agentic-web repo>`. Don't edit `*.network.json`, `agent-mcp.json`, `.well-known/`, `bridge/action-bridge.html` or `bridge/agent-manifest.json` by hand.
- To run the challenge's check on a site: `node <agentic-web>/conformance/check_site.mjs http://localhost:4345/ --local-site`. It must say PASS. Every pull request runs it on all five, and [challenge-check.md](challenge-check.md) has the last results.

## Putting one online

```bash
sh tools/build-demo-site.sh casa-alba out https://the-backend.example
```

This makes a folder to copy to any static host that lets other sites read its files. It adds the challenge's runtime, which agents on other sites need, and the backend's address. Leave the address out to keep the sample offer.
