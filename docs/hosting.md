# Hosting

Rove's page is on GitHub Pages. The backend and the five demo sites go on [Render](https://render.com), described in `render.yaml`.

> Status: online since 31 December 2026, at the six addresses below. The backend is still on the free plan, so it sleeps.

| Part | Address | Cost |
|---|---|---|
| Rove | https://shehan121.github.io/rove/ | Free |
| Backend | https://rove-trips-backend.onrender.com | Free, but sleeps. About $7 a month to stay awake |
| Demo sites | https://rove-northline.onrender.com, and the same for `tejo-cars`, `azul-palace`, `casa-alba` and `mesa-nove` | Free |

Each demo site has an address of its own because browsers and the challenge count every address as a separate site.

## The first time

1. Merge the backend and demo site pull requests into `main`.
2. In Render, choose **New**, then **Blueprint**, and connect this repo. Check the list of six services, then deploy.
3. Compare the six addresses in Render with `render.yaml`. Names are shared by everyone on Render: `rove-backend` already belongs to somebody else's project. If Render gave a service another address, correct it everywhere it appears in `render.yaml`, including `ALLOWED_ORIGINS` and `SITES`, and merge that.
4. Put the six addresses in `tools/live.json`, with no final slash, and run `npm run check-live`. It must say `ok` for all eight: the seven addresses, and a whole trip on the backend. When the trip fails, it names the step. It also shows whether Render serves the `.well-known` folder and the header that lets other sites read the files. Its documentation doesn't promise either.
5. Check that visitors are counted one by one, as below.
6. Put the backend's address in `data-backend` at the top of `index.html`, then make a whole trip on the live page. If a site shows "No answer", the backend's log in Render says why.
7. Run `npm run check-live` again a day later.

## Counting visitors one by one

The backend limits how often each visitor may ask. For that it has to know how many proxies Render puts in front of it, and Render doesn't document this. Find out once:

```bash
seq 250 | xargs -P 5 -I N curl -s -o /dev/null -w "%{http_code}\n" -H "X-Forwarded-For: 10.0.0.N" https://rove-trips-backend.onrender.com/offers | sort | uniq -c
```

It sends 250 because the count starts again every minute: with fewer, a run that crosses into a new minute can look open when it isn't.

- **Some `429`:** invented addresses don't help, which is right. Now open `/offers` straight away on a phone with Wi-Fi off. If the phone gets an error too, everyone shares one limit: raise `PROXIES` by one and try again.
- **Only `200`:** invented addresses work, so `PROXIES` is too high. Lower it by one.

## Changing something

Merging into `main` is enough. Render waits for the checks to pass, then rebuilds only what changed. A backend restart forgets every trip, so don't merge backend changes while someone is showing the demo.

To go back, open the service in Render and roll back to an earlier deploy, then undo the change in `main` too.

## During judging, 11 to 19 January 2027

- Before 11 January, change the backend's `plan` in `render.yaml` from `free` to `0.5c-512mb`, so it doesn't sleep.
- `.github/workflows/uptime.yml` looks at everything, and GitHub emails whoever last changed its schedule when something is down. It asks for twice an hour, but GitHub starts it far less often: every 4 to 7 hours on 26 and 27 December 2026. So during judging, also run `npm run check-live` yourself each morning and evening.
- Change the plan back afterwards.
