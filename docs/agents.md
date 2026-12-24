# Rove's agents: design

A proposal for issues #46, #29 and #48. Nothing here is built yet, except the rules it names.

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

## Files to add

From the challenge's example, which passes its own check (26 checks passed, and the real model request was skipped because no key was given):

- `agent-manifest.json`, `links.json`, `agent-mcp.json` and two `.well-known` files
- `rove_huddle.hocon` (what we edit) and `rove_huddle.network.json` (built from it)
- `site-actions.js` and `site.js`: connect the agent to the page
- `bridge/`: what other sites may use
- `runtime/`: copied unchanged from the challenge repo, Apache 2.0, about 2 MB

## To settle while building

- The runtime has its own key panel. It should replace "Connect an AI", so visitors connect once.
- The runtime is 1.5 MB in one file. Load it only when the visitor opens the chat, and make sure the challenge check still finds it.
- The publish step must copy the new files, including the `.well-known` folder.
