# Vertical Hub: product concept

Status: agreed with the owner, 2026-12-08. Replaces the social-network scope of the first version. `docs/design.md` follows this concept.

## 1. The problem

Indoor climbers choose where to climb with information scattered across each gym's website and Instagram:

- Which gym has **new problems or routes** this week? Resets are the main reason regulars switch gyms, and nobody aggregates them.
- What **grades** are open on each wall right now, and is it worth the trip for my level?
- **When is it quiet?** Nobody wants to queue for a boulder at 19:00.
- Are there **events** (competitions, courses) nearby?

Gyms announce resets and events by hand on social media, where the posts disappear after a day.

## 2. Positioning

**"Vertical Hub: what's new on the walls of every gym."** A hub between gyms and climbers, built around wall freshness.

- **For climbers**: one place to find gyms on a map, see recent resets, open grades, quiet hours and events, plus a personal logbook.
- **For gyms**: a small content manager to publish a reset or an event once and have it appear in the feed, the map and the gym page, and a feed for their turnstile counts.

For a technical reader the README frames it as **a multi-tenant content and data platform**: roles scoped to one gym, a CMS with drafts and an audit log, security rules tested against the emulator, an authenticated ingestion endpoint for device data with hourly buckets and a daily aggregate, and a feed derived from published content. Climbing is the context, not the selling point.

## 3. Scope

| Keep | Remove | Why |
|---|---|---|
| Gym directory, map and gym page | Chat | Real-time chat needs moderation and abuse handling far beyond a portfolio |
| Reset and event feed (the Radar) | Free-text posts, likes and comments | The feed comes from structured gym content, so there is nothing to moderate |
| Personal logbook | Friendships, notifications and user search | They only supported chat and the social feed |
| Gym CMS for staff | Partner tickets | Without chat, two climbers cannot arrange anything inside the app |
| Estimated occupancy and quiet hours (demo gyms) | Manual occupancy counter | Typed by hand, it was the weakest number; a turnstile feed replaces it (§5) |
| Accounts, roles, privacy and cookies | Public profiles | Out of the first cut: profiles are private to their owner |

## 4. Real directory and demo gyms

The map is only useful if the gyms are real, but a real gym must never carry data it did not publish. So the gyms come in two kinds, stored in the field `tipo`:

| | Directory gym (`tipo: directorio`) | Demo gym (`tipo: demo`) |
|---|---|---|
| What it is | A real gym in Spain | A fictional gym, labelled "Rocódromo de demostración" everywhere |
| Data shown | Only facts the gym publishes itself: name, address, coordinates, website, modalities, with the source and the date it was checked | Everything: walls, routes, resets, events, opening hours, estimated occupancy |
| Photos | None | Our own or freely licensed |
| Staff accounts | None | The demo staff account (§6.5) |
| Gym page | "Este rocódromo aún no publica en Vertical Hub" and a "¿Gestionas este rocódromo?" link | The full page |

The schema enforces the split: a directory gym cannot store opening hours, services, images or occupancy. A gym that asks to be removed is removed.

The seed uses **dates relative to today**, so the Radar never looks stale in the demo.

## 5. Estimated occupancy

The goal is the one the first version aimed at: count entries at the turnstiles and learn each gym's busy hours. No real turnstile is available, so a simulator stands in for it, and the page says so ("Aforo estimado · datos simulados").

- **Ingestion**: a GitHub Actions job runs every hour and plays the turnstile gateway: it posts the last hour's entries and exits for each demo gym to `POST /api/aforo`, authenticated with a shared secret. One call an hour, about 24 a day.
- **Storage**: one document per gym and day with one bucket per hour (`entradas`, `salidas`, `dentro`). One write per gym per hour, about 50 a day for two demo gyms.
- **Quiet hours**: once a day the same endpoint averages the last 28 days by weekday and hour into one summary document per gym.
- **Reading**: the gym page reads the current hour and the summary on the server, cached for 5 minutes. No visitor opens a listener, so traffic does not multiply reads.

It is "near real time" (hourly), which is honest for a demo and keeps the free quota untouched. A real gym would plug its turnstile into the same endpoint with its own key.

## 6. Main screens

1. **Radar (home)**, for a visitor without an account:
   - Header: "What's new on the walls" and a stats strip ("6 resets · 42 new routes this week").
   - Filters as chips: city, modality, grade range.
   - Main column: a timeline of reset cards (gym, sector, "2 days ago", new routes, grade range, the routes as colour dots), each linking to the gym page.
   - Side column: map with every gym (directory and demo, with different markers), upcoming events below.
   - Footer call to action: **"See it as a gym"**.
   - Mobile: list first, map as a tab.
2. **Gym page**:
   - Directory gym: facts, map, link to its website, the source, and the "not publishing yet" notice.
   - Demo gym: modalities, services, opening hours; walls as cards with a freshness bar (days since reset against the gym's cycle); grade distribution of open routes; estimated occupancy now and a quiet-hours chart; events; "log a climb" per route.
3. **My logbook**: ascents, linked to a route when it exists; gyms visited; the grade pyramid if time allows.
4. **Gym CMS**: start a reset (sector to `equipando`), publish it with its new routes (writes the reset entry and refreshes the Radar), post an event. Drafts and audit log.
5. **"See it as a gym" demo**: a read-only explanation plus a demo staff account, so a reviewer can do start reset → publish → see it on the Radar.

## 7. Analytics view (data profile)

Per demo gym: grade distribution of open routes, the real reset cycle (average days between resets per sector, from `renovaciones`) and the occupancy heatmap by weekday and hour. It shows data modelling and aggregation, not just CRUD.

## 8. Tests that prove it

- Rules tests: staff of one gym cannot write another gym; visitors only read published content; nobody writes occupancy or resets from the browser.
- Unit tests: the schemas reject a directory gym with invented fields; the occupancy maths (running total, clamping, weekly average).
- End-to-end: staff publishes a reset and it appears on the Radar.
- Reads and writes per day measured against the Spark quota.

## 9. Risks

- Real gyms: only their own published facts, each with its source and check date; no photos; removal on request. Pending a legal read before launch.
- Cold start: no real gym publishes, so the demo flow (§6.5) and the "demo" labels make that explicit.
- Scheduled GitHub Actions can start late and stop after 60 days without repository activity; a missed hour leaves a gap, not wrong data.
- Privacy: test users are fictional; real sign-ups see the privacy notice before giving an email.
