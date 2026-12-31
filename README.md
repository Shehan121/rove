# Rove

**Roam freely.** A travel agent that plans a trip, checks each site before sharing your details, and repairs the plan when a flight is delayed.

![A dotted globe behind the word Rove](media/01-cover.png)

**Try it:** https://shehan121.github.io/rove/

- **Plan:** describe your ideal trip in the chat. Rove's agent picks a destination, adds up the costs and draws the route.
- **Check:** every travel site faces four checks before it sees your details, and Rove shows the evidence. One demo hotel is dishonest on purpose.
- **Repair:** delay the flight, and Rove finds everything that no longer fits and works out new times.
- **Ask:** nothing is booked or changed until you approve it.

![A dishonest hotel is stopped: its price doubled at checkout, it asks for a card PIN, and it hides an instruction to AI agents](media/06-site-stopped.png)

It is an entry for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/), and follows the [Open Agentic Web specification](https://github.com/cognizant-ai-labs/agentic-web). Other sites' AI agents can ask Rove, and the demo sites, for facts.

## What is real

| Part | Now |
|---|---|
| The page | Covers the whole journey, on the backend. If the backend doesn't answer when a trip starts, it uses sample data and says so |
| The agent | Works with the visitor's own AI key. It plans, compares and checks, and it can run the booking demo. Only the visitor can book or approve |
| The four trust checks, the repair rules | Real rules, run on made-up sites. The backend reads each site's own page |
| The backend | Runs the whole journey, and checks the demo sites' real pages. It is [online](https://rove-trips-backend.onrender.com/health) |
| The demo sites | Five made-up travel sites, each with its own agent to chat with: [Northline](https://rove-northline.onrender.com), [Tejo Cars](https://rove-tejo-cars.onrender.com), [Azul Palace](https://rove-azul-palace.onrender.com), [Casa Alba](https://rove-casa-alba.onrender.com) and [Mesa Nove](https://rove-mesa-nove.onrender.com) |
| The travel companies, prices and bookings | Made up. Nothing is ever charged |

## Run it

```bash
git clone https://github.com/Shehan121/rove.git
cd rove
npm start
```

You need Git and Node.js 22.9 or newer, on Windows, Mac or Linux. There is nothing to install.

This starts the page, the five demo sites and the backend together. Ctrl+C stops them all.

- **http://localhost:4330/?backend** runs a whole trip on the backend, which reads the real demo sites.
- **http://localhost:4330** runs it on sample data. It never uses the public backend.

If a port is already in use, it says which one. Rove is probably still running in another window.

The booking demo works straight away. The chat needs an AI key from a service such as Otari or OpenRouter: open it with the dot in the corner, and it explains how. The key stays in your browser.

To start only one part, use `npm run page`, `npm run demo-sites` or `npm run backend`.

The backend works without any settings. To change one, copy `.env.example` to `.env` and edit the copy.

`npm test` runs the frontend and backend tests. `npm run test-browser` clicks through whole trips in Chrome, which must be installed, and saves a picture when one fails. When a pull request changes the page, the same trips also run in Firefox and in Safari on a Mac. Every pull request runs both, looks for keys left in the code, checks that the built agent files are up to date, and runs the challenge's own check on Rove and the five demo sites.

`npm run check-live` looks at everything that is online and makes a whole trip on it.

## How it is built

Plain HTML, CSS and JavaScript, with no framework and no build step. The page and the backend share the same rules, so they can't disagree.

| Folder | What it holds |
|---|---|
| `index.html`, `assets/`, `css/`, `js/`, `vendor/` | The frontend. A push to `main` publishes these to the live prototype. |
| `js/airports.js`, `assets/airports.json` | Airport search and distances, and the 4,134 airports with scheduled flights |
| `js/countries.js`, `assets/countries.txt`, `assets/best-for.json` | Which country a place is in, and what each one is best for. Edit the captions in `tools/best-for.txt`. |
| `js/huddle.js`, `js/huddleview.js` | The huddle: the rules four agents use to choose a place to stay, and how they look on the page |
| `js/brain.js` | The optional AI: it reads a question and words the answer, using the visitor's own key. It never picks the hotel |
| `rove_huddle.hocon` | Rove's agent: its instructions and tools. After a change, run the build command at the top of the file |
| `js/agenttools.js`, `js/triptools.js`, `js/site-actions.js`, `bridge/` | The agent's tools, what it can do on the page, and what other sites' agents may use |
| `js/assistant.js`, `js/creature.js` | The dot in the corner, its chat window and the ideal-trip box; how the dot creatures are drawn |
| `js/steady.js` | Keeps the chat going when the AI service is at its limit or sends an empty answer |
| `agent-manifest.json`, `agent-mcp.json`, `links.json`, `.well-known/`, `rove_huddle.network.json` | How other agents find and run Rove. All but the manifest and `links.json` are built, so don't edit them by hand |
| `runtime/` | The challenge's browser runtime, copied unchanged |
| `js/pages.js` | The three pages, each one screen tall, and moving one page per scroll |
| `.env.example` | Every backend setting, with `DEMO_CONTROLS=off` taking away the delay and taxi price controls |
| `js/journey.js` | One trip from start to finish, on the backend or on the sample data. `data-backend` in `index.html` holds the backend's address |
| `js/trip.js` | The sample trip and the repair rules, separate from the page code |
| `backend/` | The backend: `server.js` starts it, `app.js` reads requests and sends replies, `routes.js` says what each request does, `pages.js` reads the demo sites' pages, `checks.js` checks them and picks the sites, `bookings.js` books the trip, `repairs.js` handles a late flight, `sites.js` asks the demo sites what is free, `limits.js` slows down anyone who asks too often, `store.js` keeps trips in memory, `sample.js` holds the demo's starting data, and `test/` tests it. It is never published to the live prototype. |
| `demo-sites/` | The fictional travel sites Rove checks, one folder each. `npm start` serves them, and `docs/demo-sites.md` explains how to add one. |
| `docs/agents.md`, `docs/agent-safety.md` | How Rove's agent works, and how we tried to trick it |
| `docs/challenge-check.md` | The last results of the challenge's check on all six sites |
| `docs/devpost.md`, `media/` | The text and images for our Devpost page |
| `docs/hosting.md`, `render.yaml` | How the backend and demo sites go online |
| `docs/api.md` | What the page and the backend send each other. Change it before the code. |
| `test/` | Frontend tests |

### Working on it

- Work on a branch and open a pull request into `main`.
- The backend uses Node.js with no framework. `docs/hosting.md` explains how it goes online.
- Never commit keys or passwords. `.env` files are already ignored.

## Credits

The chat and agent calls run on the runtime from the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) repository, used unchanged under the [Apache License 2.0](vendor/agentic-web.LICENSE.txt).

The globe is [COBE](https://github.com/shuding/cobe) by Shu Ding, with a small change that makes the airport dots pop at the cursor, used under the [MIT License](vendor/cobe.LICENSE.txt). The airports come from [OurAirports](https://ourairports.com/data/), which is public domain; `tools/build-airports.py` rebuilds the list. The country map comes from [Natural Earth](https://www.naturalearthdata.com/), also public domain. Most country pictures are [Noto Emoji](https://github.com/googlefonts/noto-emoji) by Google, turned into dots and used under the [Apache License 2.0](vendor/noto-emoji.LICENSE.txt); the rest, in `tools/pictures/`, are our own. The fonts are [Geist Pixel](vendor/fonts/geist-pixel.LICENSE.txt) by Vercel and basement.studio, and [Departure Mono](vendor/fonts/departure-mono.LICENSE.txt) by Helena Zhang, both under the SIL Open Font License.

## Licence

[MIT](LICENSE). The parts listed under Credits keep their own licences, including everything in `runtime/` and `vendor/`.
