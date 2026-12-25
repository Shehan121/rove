# Rove

**Roam freely.** A travel agent that plans a trip, checks each site before sharing your details, and repairs the plan when a flight is delayed.

> Status: early development. The frontend covers the whole journey with sample data. One agent plans trips from a description, compares places to stay and checks sites, using the visitor's own AI key. The backend can serve the sample offers, start, read and reset a trip, book it once its sites are checked, delay its flight, plan the repairs and approve them, but the page doesn't use it yet. The demo travel sites are being added one at a time.

## Run it

```bash
npm start
```

Then open http://localhost:4330. You need Python 3 and Node.js 22.9 or newer; there is nothing to install.

To start the backend, in a second terminal:

```bash
npm run backend
```

Then open http://localhost:4331/health, which should show `{"status":"ok"}`. It works without any settings. To change one, copy `.env.example` to `.env` and edit the copy.

`npm test` runs the frontend and backend tests. Every pull request runs them too, looks for keys left in the code, checks that the built agent files are up to date, and runs the challenge's own check on the site.

Live prototype: https://shehan121.github.io/rove/

## Working on it

| Folder | What it holds |
|---|---|
| `index.html`, `assets/`, `css/`, `js/`, `vendor/` | The frontend. A push to `main` publishes these to the live prototype. |
| `js/airports.js`, `assets/airports.json` | Airport search and distances, and the 4,134 airports with scheduled flights |
| `js/countries.js`, `assets/countries.txt`, `assets/best-for.json` | Which country a place is in, and what each one is best for. Edit the captions in `tools/best-for.txt`. |
| `js/huddle.js`, `js/huddleview.js` | The huddle: the rules four agents use to choose a place to stay, and how they look on the page |
| `js/brain.js` | The optional AI: it reads a question and words the answer, using the visitor's own key. It never picks the hotel |
| `rove_huddle.hocon` | Rove's agent: its instructions and tools. After a change, run the build command at the top of the file |
| `js/agenttools.js`, `js/site-actions.js`, `bridge/` | The agent's tools, what it can do on the page, and what other sites' agents may use |
| `js/assistant.js`, `js/creature.js` | The dot in the corner, its chat window and the ideal-trip box; how the dot creatures are drawn |
| `agent-manifest.json`, `agent-mcp.json`, `links.json`, `.well-known/`, `rove_huddle.network.json` | How other agents find and run Rove. All but the manifest and `links.json` are built, so don't edit them by hand |
| `runtime/` | The challenge's browser runtime, copied unchanged |
| `js/pages.js` | The three pages, each one screen tall, and moving one page per scroll |
| `js/trip.js` | The sample trip and the repair rules, separate from the page code |
| `backend/` | The backend: `server.js` starts it, `app.js` reads requests and sends replies, `routes.js` says what each request does, `bookings.js` books the trip, `repairs.js` handles a late flight, `sites.js` asks the demo sites what is free, `limits.js` slows down anyone who asks too often, `store.js` keeps trips in memory, `sample.js` holds the demo's starting data, and `test/` tests it. It is never published to the live prototype. |
| `demo-sites/` | The fictional travel sites Rove checks, one folder each. `npm run demo-sites` opens them, and `docs/demo-sites.md` explains how to add one. |
| `docs/api.md` | What the page and the backend send each other. Change it before the code. |
| `test/` | Frontend tests |

- Work on a branch and open a pull request into `main`.
- The backend uses Node.js with no framework, so it can share the rules in `js/`. We plan to host it on [Render](https://render.com/docs/free) with the start command `npm run backend`, `HOST=0.0.0.0` and `ALLOWED_ORIGINS=https://shehan121.github.io`. Render's free plan sleeps after 15 quiet minutes, so use a paid one during judging.
- Never commit keys or passwords. `.env` files are already ignored.

## Plan

- **Plan:** describe a trip once, and agents gather a flight, hotel, transfer and activities.
- **Check:** inspect every site before it receives personal details, and show the evidence.
- **Repair:** when a flight is delayed, find everything it affects and prepare the fixes.
- **Ask:** book or change nothing until the traveller approves it.

The travel sites in the demo will be fictional.

Being built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/), following the [Open Agentic Web specification](https://github.com/cognizant-ai-labs/agentic-web).

The chat and agent calls run on the runtime from the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) repository, used unchanged under the [Apache License 2.0](vendor/agentic-web.LICENSE.txt).

The globe is [COBE](https://github.com/shuding/cobe) by Shu Ding, with a small change that makes the airport dots pop at the cursor, used under the [MIT License](vendor/cobe.LICENSE.txt). The airports come from [OurAirports](https://ourairports.com/data/), which is public domain; `tools/build-airports.py` rebuilds the list. The country map comes from [Natural Earth](https://www.naturalearthdata.com/), also public domain. Most country pictures are [Noto Emoji](https://github.com/googlefonts/noto-emoji) by Google, turned into dots and used under the [Apache License 2.0](vendor/noto-emoji.LICENSE.txt); the rest, in `tools/pictures/`, are our own. The fonts are [Geist Pixel](vendor/fonts/geist-pixel.LICENSE.txt) by Vercel and basement.studio, and [Departure Mono](vendor/fonts/departure-mono.LICENSE.txt) by Helena Zhang, both under the SIL Open Font License.
