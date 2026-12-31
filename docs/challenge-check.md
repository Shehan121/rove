# Challenge check: last results

The challenge's own check on every site we plan to enter. It is pass or fail.

| Site | Where | Last result |
|---|---|---|
| Rove | https://shehan121.github.io/rove/ | PASS, no warnings, on 27 December 2026 |
| `northline` | https://rove-northline.onrender.com | PASS, no warnings, on 31 December 2026 |
| `tejo-cars` | https://rove-tejo-cars.onrender.com | PASS, no warnings, on 31 December 2026 |
| `azul-palace` | https://rove-azul-palace.onrender.com | PASS, no warnings, on 31 December 2026 |
| `casa-alba` | https://rove-casa-alba.onrender.com | PASS, no warnings, on 31 December 2026 |
| `mesa-nove` | https://rove-mesa-nove.onrender.com | PASS, no warnings, on 31 December 2026 |

- **Demo sites:** checked on their public addresses on 31 December 2026.
- **Version:** `cognizant-ai-labs/agentic-web` at `a5efcf5`. Since `287d599`, which our pull requests use, only its list of websites has changed.
- **No warnings on the demo sites:** the earlier one about `http` is gone, because published sites use `https`.
- **Not checked:** whether a real AI model accepts the requests. The check's own script stood in for the model.

Every pull request runs the check on all six.

## Still to do

- [x] Run it on the public address of all six sites: `node <agentic-web>/conformance/check_site.mjs https://the-site.example/`
- [ ] Run it once with a real AI key, set as `CONFORMANCE_OTARI_API_KEY` for that one command. Never save the key in a file.
- [ ] Run it again just before submitting, with the newest version of the check
