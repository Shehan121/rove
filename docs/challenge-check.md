# Challenge check: last results

The challenge's own check on every site we plan to enter. It is pass or fail.

| Site | Result on 25 December 2026 |
|---|---|
| Rove | PASS |
| `northline` | PASS |
| `tejo-cars` | PASS |
| `azul-palace` | PASS |
| `casa-alba` | PASS |
| `mesa-nove` | PASS |

- **Where:** each site as it would be published, served on our own computer. The demo sites aren't online yet.
- **Version:** `cognizant-ai-labs/agentic-web` at `287d599`.
- **One warning on each site:** it uses `http`. That is only because it ran on our computer: the published sites use `https`.
- **Not checked:** whether a real AI model accepts the requests. The check's own script stood in for the model.

Every pull request runs the check on all six.

## Still to do

- [ ] Run it on the public address of all six sites, once they are online: `node <agentic-web>/conformance/check_site.mjs https://the-site.example/`
- [ ] Run it once with a real AI key, set as `CONFORMANCE_OTARI_API_KEY` for that one command. Never save the key in a file.
- [ ] Run it again just before submitting, with the newest version of the check
