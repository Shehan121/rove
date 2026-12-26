# Devpost entry

What to put on the Devpost page. Every sentence here matches what is built today. If the site changes, change this first.

Lines marked **[when live]** become true only when the backend and the demo sites are online. Leave them out until then.

## Elevator pitch

Rove checks every travel site before it sees your details, and rebuilds your trip when your flight is late. You approve every change with one tap.

## Gallery, in this order

| Image | Caption |
|---|---|
| `media/01-cover.png` | Rove. Roam freely. |
| `media/05-start.png` | Describe your ideal trip, or pick a place on the globe. |
| `media/06-site-stopped.png` | A dishonest hotel is stopped, with the evidence. |
| `media/07-new-plan.png` | The flight is three hours late. Every fix, with one approval. |
| `media/08-huddle.png` | Price, quality and trust argue, then agree on one hotel. |
| `media/02-delay-board.png` | One delay, and everything it moves. |
| `media/03-trust-check.png` | Four checks before a site sees your details. |
| `media/04-one-tap.png` | Nothing changes until you say so. |

Images 5 to 8 are real screenshots of the page. The others are drawn.

## Story

```markdown
## Inspiration
One late flight can undo a whole trip. The transfer leaves without you, the hotel
doesn't know you're coming, and you spend your first evening fixing it on your phone.
Travel apps are good at telling you something went wrong. We wanted one that sorts it out.

There's a second problem: if AI agents are going to book for us, how do they know
which sites to trust? Rove tackles both.

## What it does
- **Plans:** describe your ideal trip in the chat. Rove's agent suggests a destination,
  adds up estimated costs and draws the route on a globe with 4,134 real airports.
- **Checks:** in the booking demo, every site faces four checks before it sees your
  details: a price that changes at checkout, details it doesn't need, unclear refund
  terms, and hidden instructions aimed at AI agents. Rove shows its evidence.
- **Repairs:** delay the flight, and Rove finds every booking that no longer fits and
  works out new times.
- **Asks:** nothing changes until you approve it, with one tap. If a price moves before
  you press the button, the approval stops.
- **Chats or clicks:** the chat can run the whole booking demo on the page. Booking and
  approving always take your own click.
- **Answers other agents:** any site's AI agent can ask Rove to plan a trip, compare
  places to stay or check a site.

The travel companies, prices, bookings and delay are made up, and nothing is really
booked. The checks, the repair rules and the agent really run.

## How we built it
Rove is plain HTML, CSS and JavaScript, with no framework. It follows the Open Agentic
Web specification and runs on its browser runtime, so the agent works in the visitor's
own browser, on the visitor's own AI key.

Fixed rules handle prices, times and trust, so those results never depend on a guess by
an AI model. The model handles the conversation. The interface is made of dots: the
globe, the clock and the four characters that argue about hotels.

We also built five small fictional travel sites. Each has its own agent, and one of them
is dishonest on purpose, so there is something real to catch. All six sites pass the
challenge's own check.

## Challenges we ran into
**Balancing automatic with safe.** Stress-free travel suggests an agent that acts alone,
but nobody wants surprise charges. Rove prepares every fix itself, then asks once.

**Catching hidden instructions.** Our first check looked good on our own examples. Then
we wrote 20 new tricks, and it caught 3. We added many more patterns, but a clever trick
can still get past them. So the agent can't book or pay at all, whatever a page tells it.

**Being honest about trust.** No check can prove a site is safe. Rove shows what it
checked instead of promising certainty.

## Accomplishments that we're proud of
- One approval covers a whole chain of repairs
- Trust checks happen before personal details are shared, not after
- The whole booking demo works with only a keyboard, and every change is written out for
  screen readers

## What we learned
Automation only feels relaxing when you can see it and stop it. Trust works better as
evidence than as a score. And some jobs, such as adding up prices, should never be left
to an AI model.

## What's next for Rove
- Connect to real airlines and hotels
- Watch trips in the background, even when the page is closed
- Handle cancellations, missed connections and group trips
- Let travellers set limits, such as "fix anything under €20 without asking"
```

**[when live]** Add to "How we built it": "A small Node.js backend keeps each trip, reads every site again before booking, and books all four or none."

## Built with

HTML, CSS, JavaScript, Node.js, WebGL, COBE, Open Agentic Web, Otari, GitHub Pages, GitHub Actions. **[when live]** Render.

## Links

- Try it: https://shehan121.github.io/rove/
- Code: https://github.com/Shehan121/rove
- **[when live]** The five demo sites

## Before submitting

- [ ] Read the story once more against the live site
- [ ] Take the four screenshots again if the page has changed: 1200 by 800 pixels, at double sharpness
- [ ] Add the video link
- [ ] Fill in the Otari questions: the account's email, and a sentence or two about a problem we had. Don't write the email in this repo.
- [ ] Read the rules again for anything about naming the tools we used. On 25 December 2026 they had no such rule.
