# Rove's agents: design

For issues #46, #29, #47 and #48. This is built. The backend and the demo sites are built too, but not online yet.

## The team

| Agent | Job | Tools |
|---|---|---|
| Rove | The front agent. Talks to the visitor, or to another site's agent, and gives the answer | the nine below: seven on Rove's page, four for other sites |

Penny (price), Star (quality) and Guard (trust) stay as the voices of the rules, not separate AI agents. The rules already give each one's reasons, so separate agents would add cost and waiting without changing the answer. The challenge needs only one agent.

## Tools

| Tool | Does | Changes anything? | Shared with other sites |
|---|---|---|---|
| `plan_trip` | Takes two cities, the nights, cost estimates and a budget. Finds both among the real airports, works out the distance and a rough time in the air, and adds up the costs | No | Yes, any site |
| `compare_places` | Takes up to four places (name, price, fees, rating, number of guests, and anything known about the site), a budget and what matters most. `js/huddle.js` picks one and gives each reason | No | Yes, any site |
| `check_site` | Takes a site's quoted price, checkout price, the details it asks for, its refund terms and its text. `js/trust.js` gives the verdict | No | Yes, any site |
| `get_sample_places` | The four made-up hotels on the page | No | Yes, any site |
| `show_trip` | Stands in for `plan_trip` on Rove's page: the same answer, and it draws the route on the globe | Only the picture | No |
| `show_debate` | Stands in for `compare_places` on Rove's page: the same answer, and it plays the debate | Only the picture | No |
| `start_trip` | Starts the booking demo: finds the sites, runs the checks and swaps any site that fails | The page. Books nothing | No |
| `delay_flight` | Makes the booked flight 1, 3 or 6 hours late and works out a new plan | The page. Changes no booking | No |
| `get_trip` | Reads the demo's step, sites, total, plan and buttons | No | No, it shows a visitor's trip |

**No tool books or approves.** The agent leads up to "Book the trip" or "Approve all", and the visitor presses it.

A place sent without site details can't be called trusted. The result then has `must_say`, a sentence the agent has to include, because a real AI model once left it out. Part of the details, such as only its page text, can stop a place but never clears it.

## What Rove must say it can't do

- Book, approve or pay for anything: only the visitor's own click does that
- Look up real prices, ratings or free rooms: it judges only what it is given
- Promise a site is safe: the checks look only at the details sent
- Name real flights or free rooms: a trip plan is ideas from the AI, and its costs are estimates

[agent-safety.md](agent-safety.md) lists the attacks we tried, and what is still open.

## How a visitor asks

- The dot in the corner opens the chat. It is `js/assistant.js` and stays on every part of the page.
- "Describe your ideal trip" on the first screen sends those words to the chat. Without a key they wait until one is connected.

## How the chat and the page share a trip

- A tool sends the page a `rove:drive` event. `js/app.js` answers it with the same functions its buttons use, so clicking, chatting or mixing them runs one trip.
- The answer is always what the page shows afterwards, also when something went wrong or the visitor clicked in between.
- A booked trip is never replaced from the chat. Only the visitor can start again.
- What a site hides for AI agents is never repeated to the agent. It hears only that something was found.
- On a phone, where the chat covers the page, a button at its top leads to "Review and book" or "Review the new plan".
- The trust checks run on the backend, or on the sample data. The chat contacts no demo site itself, so it stays far below the limit of four partner sites per message.

## How another site's agent asks

1. It lists `https://shehan121.github.io/rove/rove_huddle` as a partner.
2. Its visitor agrees to contact Rove.
3. Rove's agent runs in that visitor's browser, on that visitor's key. Rove gets only the request.
4. Rove's shared tools run in a hidden frame from Rove's site and return the pick and the reasons.

## Staying within a free AI account

Groq's free account allows 8,000 tokens a minute, and one message asks the AI two or three times. Everything the AI can do is sent each time, so:

- The page leaves out `plan_trip` and `compare_places`, because `show_trip` and `show_debate` do the same. A test keeps the instructions and tools under 11,000 characters.
- `js/steady.js` waits when the AI service says it is at its limit, for at most 45 seconds, and the chat shows how long. A longer limit is shown as an error.
- It also asks once more when the AI sends an empty answer. It repeats only the question to the AI, never a tool.

## Files

- `rove_huddle.hocon`: the agent's instructions. Edit this, then run the command at its top to rebuild the files made from it
- `agent-manifest.json` and `links.json`: edited by hand
- `rove_huddle.network.json`, `agent-mcp.json`, `.well-known/`, `bridge/action-bridge.html` and `bridge/agent-manifest.json`: built
- `js/agenttools.js`: the shared tools. `js/triptools.js` has the three for the booking demo. `js/site-actions.js` adds them, `show_trip` and `show_debate`, and `bridge/bridge-actions.js` shares the reads
- `js/assistant.js`: starts the chat. `js/steady.js` keeps it going through short limits and empty answers
- `runtime/`: copied unchanged from the challenge repo, Apache 2.0

## Decisions

- The chat's settings replaced the old "Connect an AI" form. One key serves the chat and the question box.
- The runtime loads with the page. Its 1.5 MB file is fetched only for agents with tools that Rove doesn't use.
- The chat uses the model chosen in its settings. The question box always uses the model named in `js/brain.js`.

## Tested from other sites

On 26 December 2026 a small separate travel site and a temporary copy of the Casa Alba demo site each asked Rove three things: compare two hotels, check a dishonest site and plan a trip. All six answers were correct. Each time the visitor had to agree first, and Rove had only its four shared tools.

Everything ran on one computer, and a script stood in for the AI model. So this shows that the connection works, not how well a real model asks.

## Check it

With the challenge repo next to this one and `npm start` running:

```bash
node ../agentic-web/conformance/check_site.mjs http://localhost:4330/ --local-site
```
