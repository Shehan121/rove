# Challenge check: last results

The challenge's own check on every site we plan to enter. It is pass or fail.

| Site | Where | Result on 27 December 2026 |
|---|---|---|
| Rove | https://shehan121.github.io/rove/ | PASS, no warnings |
| `northline` | Our own computer | PASS |
| `tejo-cars` | Our own computer | PASS |
| `azul-palace` | Our own computer | PASS |
| `casa-alba` | Our own computer | PASS |
| `mesa-nove` | Our own computer | PASS |

- **Demo sites:** built as they would be published, but they aren't online yet.
- **Version:** `cognizant-ai-labs/agentic-web` at `a5efcf5`. Since `287d599`, which our pull requests use, only its list of websites has changed.
- **One warning on each demo site:** it uses `http`. That is only because it ran on our computer: published sites use `https`.
- **Not checked:** whether a real AI model accepts the requests. The check's own script stood in for the model.

Every pull request runs the check on all six.

## Still to do

- [ ] Run it on the public address of all six sites, once they are online. Rove is done: `node <agentic-web>/conformance/check_site.mjs https://the-site.example/`
- [ ] Run it once with a real AI key, set as `CONFORMANCE_OTARI_API_KEY` for that one command. Never save the key in a file.
- [ ] Run it again just before submitting, with the newest version of the check
