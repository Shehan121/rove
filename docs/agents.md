# Rove's agents: design

For issues #46, #29 and #48. This is built. The backend and the demo travel sites are not.

## The team

| Agent | Job | Tools |
|---|---|---|
| Rove | The front agent. Talks to the visitor, or to another site's agent, and gives the answer | all four below |

Penny (price), Star (quality) and Guard (trust) stay as the voices of the rules, not separate AI agents. The rules already give each one's reasons, so separate agents would add cost and waiting without changing the answer. The challenge needs only one agent.

## Tools

| Tool | Does | Changes anything? | Shared with other sites |
|---|---|---|---|
| `compare_places` | Takes up to four places (name, price, fees, rating, number of guests), a budget and what matters most. `js/huddle.js` picks one and gives each reason | No | Yes, any site |
| `check_site` | Takes a site's quoted price, checkout price, the details it asks for, its refund terms and its text. `js/trust.js` gives the verdict | No | Yes, any site |
| `get_sample_places` | The four made-up hotels on the page | No | Yes, any site |
| `show_debate` | Plays the debate on Rove's page | Only the picture | No |

A place sent without site details can't be called trusted. The answer must say "not checked".

## What Rove must say it can't do

- Book or pay for anything
- Look up real prices, ratings or free rooms: it judges only what it is given
- Promise a site is safe: the checks look only at the details sent
- Plan flights and whole trips by chat, until the demo sites exist

## How another site's agent asks

1. It lists `https://shehan121.github.io/rove/rove_huddle` as a partner.
2. Its visitor agrees to contact Rove.
3. Rove's agent runs in that visitor's browser, on that visitor's key. Rove gets only the request.
4. Rove's shared tools run in a hidden frame from Rove's site and return the pick and the reasons.

## Files

- `rove_huddle.hocon`: the agent's instructions. Edit this, then run the command at its top to rebuild the files made from it
- `agent-manifest.json` and `links.json`: edited by hand
- `rove_huddle.network.json`, `agent-mcp.json`, `.well-known/`, `bridge/action-bridge.html` and `bridge/agent-manifest.json`: built
- `js/agenttools.js`: the shared tools. `js/site-actions.js` adds `show_debate`, and `bridge/bridge-actions.js` shares the other three
- `js/assistant.js`: starts the chat
- `runtime/`: copied unchanged from the challenge repo, Apache 2.0

## Decisions

- The chat's settings replaced the old "Connect an AI" form. One key serves the chat and the question box.
- The runtime loads with the page. Its 1.5 MB file is fetched only for agents with tools that Rove doesn't use.
- The chat uses the model chosen in its settings. The question box always uses the model named in `js/brain.js`.

## Check it

With the challenge repo next to this one and `npm start` running:

```bash
node ../agentic-web/conformance/check_site.mjs http://localhost:4330/ --local-site
```
