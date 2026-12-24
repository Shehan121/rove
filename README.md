# Rove

**Roam freely.** A travel agent that plans a trip, checks each site before sharing your details, and repairs the plan when a flight is delayed.

> Status: early development. The frontend skeleton works with a sample trip. The agents, trust checks and demo travel sites aren't built yet.

## Run it

```bash
npm start
```

Then open http://localhost:4330. `npm test` checks the repair rules. You need Python 3 and Node.js; there is nothing to install.

## Plan

- **Plan:** describe a trip once, and agents gather a flight, hotel, transfer and activities.
- **Check:** inspect every site before it receives personal details, and show the evidence.
- **Repair:** when a flight is delayed, find everything it affects and prepare the fixes.
- **Ask:** book or change nothing until the traveller approves it.

The travel sites in the demo will be fictional.

Being built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/), following the [Open Agentic Web specification](https://github.com/cognizant-ai-labs/agentic-web).

The globe is [COBE](https://github.com/shuding/cobe) by Shu Ding, used under the [MIT License](vendor/cobe.LICENSE.txt).
