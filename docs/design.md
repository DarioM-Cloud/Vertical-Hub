# Vertical Hub: design

Status: proposed (2026-12-08), scope revised the same day after `docs/concept.md`. Author: Dario Martín de la Fuente.

Vertical Hub is a hub between climbing gyms and climbers: a map of real gyms, a feed of wall resets and events, estimated occupancy with quiet hours, and a personal logbook. Gym staff publish their content from a small CMS. This document describes the data model, content management, authentication, data ingestion and privacy before the app is deployed publicly on Vercel. The product reasons are in `docs/concept.md`.

Collection and field names stay in Spanish, like the rest of the code and the interface.

## 1. Goals

1. No user can raise their own permissions, read another user's private data or write content they do not own.
2. Gym staff manage their gym's content from the app itself, with drafts, validation and an audit trail. Firestore is the content store: no redeploy is needed to change content.
3. Sessions use an `httpOnly` cookie, and admin pages are protected on the server, not only in the browser.
4. Real gyms carry only facts they publish themselves; everything invented lives in clearly labelled demo gyms, and the schema enforces it.
5. Device data (turnstile counts) enters through one authenticated endpoint and is stored in hourly buckets with a daily aggregate, within the free quota.
6. The app follows the GDPR: data minimisation, a privacy and cookie policy, and account deletion and export.
7. Every security rule is covered by an automated test that runs in CI.

Out of scope: native apps, payments, chat and any other social feature (concept §3), and real turnstile hardware.

## 2. Starting point and what it fixes

The first version was a coursework project. It works, but it was not built to be public.

| Problem today | Evidence | Fix in this design |
|---|---|---|
| A user can make themselves superadmin | `firestore.rules` lets the owner write any field of `usuarios/{uid}`, including `rol` | Roles move to Firebase Auth custom claims, which only the server can set (§5.2) |
| Ascents only work for superadmins | The collection falls to the catch-all rule in `firestore.rules` | One explicit rule per collection, each with tests (§5.3) |
| Any signed-in user can read every user's email | `usuarios/{uid}` stores `email` and is readable by any signed-in user | Email lives only in Firebase Auth, and profiles are readable by their owner only (§4) |
| Chat, posts, friendships, notifications and partner tickets have no working rules, claim encryption that does not exist and need moderation | Old `firestore.rules`, `components/templates/mensajes` | Removed from the product (concept §3) |
| Content has no draft state or history | Admin pages write straight to the live document | Draft and published states plus an audit log (§6) |
| No tests and no CI | Repository | Rules tests with the emulator and GitHub Actions (§10) |
| A Google Maps key is in the public git history | An old commit of `components/_base/ui/map/index.jsx` | The map moves to Leaflet with OpenStreetMap, which needs no key; the old key is restricted or deleted |
| `/rocodromos` does not work | It renders its template without props (`app/rocodromos/page.jsx`) | Fixed in the views phase (§7.4) |
| Occupancy is a number typed by hand and called "tiempo real" | `aforoActual` written from the staff dashboard | Estimated occupancy from a turnstile feed, labelled as simulated (§6.2) |
| Seed and one-off pages are open to anyone | `/seed` and `/admin-fotos` write gym documents with no role check | Removed from the app; one-off jobs live in `scripts/` (§7.1) |
| Auth listeners leak | `hooks/useAuth.jsx` returns `unsubscribeDoc` inside the auth callback, so it never runs, and every card calls the hook | One session provider for the whole app (§7.2) |
| Private data is hidden, not protected | The private logbook is downloaded and only hidden in the view | Rules decide what is read (§5.3) |
| Accessibility gaps | No `:focus-visible` style, `outline: none` in many rules, a modal with no dialog semantics, icon-only buttons without names, white on `#3b82f6` at 3.68:1 | WCAG 2.2 AA checklist (§7.3) |

## 3. Architecture

The app moves from a static export (`output: 'export'`) to Next.js with a server on Vercel. A static site cannot set an `httpOnly` cookie, check a role on the server or receive device data, and all three are needed.

```mermaid
flowchart LR
  B[Browser] -->|pages, server actions| V[Next.js on Vercel]
  B -->|own writes, checked by rules| F[(Firestore, europe-west4)]
  G[GitHub Actions: simulated turnstile, hourly] -->|POST /api/aforo, shared secret| V
  V -->|validated uploads| S[(Vercel Blob)]
  B -->|sign-in| A[Firebase Auth]
  V -->|Admin SDK: session cookies, claims, CMS writes, audit, occupancy| A
  V -->|Admin SDK, cached reads| F
  B -->|map tiles, no cookies| M[OpenStreetMap tiles]
```

- **Firebase Auth** signs users in. The server turns the ID token into a session cookie.
- **Firestore** holds profiles, logbooks, gym content and occupancy buckets.
- **Next.js server** (route handlers, server actions and `proxy.js`) does everything that needs trust: creating and revoking sessions, setting roles, writing gym content, receiving turnstile data, writing the audit log and deleting accounts.
- **Public pages are Server Components.** The Radar and the gym pages read Firestore with the Admin SDK and cache the result; publishing calls `revalidateTag`, so a change shows up at once without a deploy, and visitors never open a listener. Real-time listeners stay only in the CMS, where a few staff use them.
- **Files** (gym photos, avatars) go to **Vercel Blob**, uploaded through a route handler that checks the session, the type and the size. Firebase Storage would need the paid Blaze plan.
- **Map**: Leaflet with OpenStreetMap tiles. Google Maps needs a billing account, and linking one to the Firebase project would move it to Blaze.
- **Cost ceiling**: Firebase stays on the free Spark plan and Vercel on Hobby. Neither has a payment method, so going over a quota pauses the service instead of charging. That is deliberate while the reach of the site is unknown.
- **Region**: a new Firebase project (`vertical-hub-eu`) with Firestore in `europe-west4` (Netherlands), so personal data stays in the EU, in the country the project is run from.

Folder layout stays as it is (`app/`, `components/`, `hooks/`, `lib/`). New server code goes in `lib/server/` and `app/api/`.

## 4. Data model

Firestore is a document database, so the model follows the screens' queries rather than normalised tables. Each document has one owner, and that decides who may write it.

```mermaid
erDiagram
  usuarios ||--o{ ascensiones : "subcollection"
  usuarios ||--|| perfiles : "public copy, same id"
  usuarios ||--o{ seguidores : "subcollection"
  usuarios ||--o{ siguiendo : "subcollection, mirror of seguidores"
  usuarios ||--o{ eventosGuardados : "subcollection, references to avisos"
  usuarios ||--o| calendariosPrivados : "feed link, by token hash"
  rocodromos ||--o{ sectores : "subcollection"
  rocodromos ||--o{ vias : "subcollection"
  rocodromos ||--o{ avisos : "subcollection"
  rocodromos ||--o{ renovaciones : "subcollection"
  rocodromos ||--o{ aforoDias : "subcollection, demo only"
  rocodromos ||--o| aforoResumen : "subcollection, demo only"
  sectores ||--o{ vias : "sectorId"
  sectores ||--o{ renovaciones : "sectorId"
```

| Path | Key fields | Written by | Read by |
|---|---|---|---|
| `usuarios/{uid}` | `nombre`, `fotoPerfil`, `gradoMax`, `nivelEscalada`, `modalidadFavorita`, `rocodromoHabitual`, `ubicacion`, `creadoEn` | Owner (profile fields only); server (`rol`, `adminRocoId`, `bloqueado` mirrors) | Owner; superadmins |
| `usuarios/{uid}` (update) | Profile fields | Server (`guardarPerfil`), which also writes `perfiles/{uid}` | |
| `usuarios/{uid}/ascensiones/{id}` | `rocodromoId`, `rocodromoNombre`, `viaId`, `viaNombre`, `grado`, `modalidad`, `estilo`, `intentos`, `fecha`, `creadoEn` | Server (`lib/actions/escalador.js`), so the level never drifts | Owner; other climbers through the server when lib/conexiones.js allows it |
| `perfiles/{uid}` | `nombre`, `nombreBusqueda`, `bio`, `ubicacion`, `rocodromoHabitual`, `modalidadFavorita`, `esPrivado`, `nivel` (`boulder`, `deportiva`), `totalAscensiones`, `actualizadoEn` | Server only | Server only (pages render it for signed-in climbers) |
| `usuarios/{uid}/seguidores/{otro}` and `usuarios/{otro}/siguiendo/{uid}` | `estado` (`pendiente`, `aceptado`), `desde` | Server only, both sides in one batch | Server only |
| `usuarios/{uid}/eventosGuardados/{gymId}__{eventoId}` | `gymId`, `eventoId`, `guardadoEn` | Server only (`guardarEvento`, `quitarEvento`), up to 200 | Server only: `/perfil` and the climber's feed |
| `usuarios/{uid}/privado/calendario` and `calendariosPrivados/{sha256}` | `hash`, `creadoEn`; `uid`, `creadoEn` | Server only, both in one transaction | Server only |
| `rocodromos/{id}` | `tipo` (`directorio`, `demo`), `nombre`, `slug`, `ciudad`, `provincia`, `direccion`, `lat`, `lng`, `web`, `modalidades`, `fuente`, `verificadoEn`; demo only: `servicios`, `horario`, `imagenUrl`, `aforoCapacidad`; `estado`, `actualizadoPor`, `actualizadoEn` | Server (CMS, migration) | Anyone when `estado == publicado`; staff always |
| `rocodromos/{id}/sectores/{id}` | `nombre`, `zona`, `gradoPredominante`, `diasRenovacion`, `situacion` (`abierto`, `equipando`), `ultimaRenovacion`, `orden`, `estado` | Staff (CMS) | As the gym |
| `rocodromos/{id}/vias/{id}` | `nombre`, `grado`, `colorNombre`, `colorHex`, `sectorId`, `fechaApertura`, `estado` | Staff (CMS) | As the gym |
| `rocodromos/{id}/avisos/{id}` | `titulo`, `mensaje`, `tipo` (`informativo`, `evento`, `alerta`), `fechaEvento`, `publicarDesde`, `caducaEn`, `estado` | Staff (CMS) | As the gym |
| `rocodromos/{id}/renovaciones/{id}` | `sectorId`, `sectorNombre`, `rocodromoNombre`, `ciudad`, `modalidad`, `fecha`, `viasNuevas`, `gradoMin`, `gradoMax`, `colores`, `publicadaPor` | Server, when a reset is published | Anyone |
| `rocodromos/{id}/aforoDias/{AAAA-MM-DD}` | `fecha`, `capacidad`, `fuente` (`simulado`), `horas` (map `"HH"` → `entradas`, `salidas`, `dentro`), `actualizadoEn` | Server (ingestion endpoint) | Server only |
| `rocodromos/{id}/aforoResumen/semanal` | `media` (map `"d-HH"` → average people inside), `diasMuestra`, `fuente`, `calculadoEn` | Server (daily) | Server only |
| `auditoria/{id}` | `actor`, `accion`, `ruta`, `antes`, `despues`, `fecha` | Server only | Superadmins |

Design choices:

- **No email in Firestore.** Firebase Auth already holds it, and nobody else needs it.
- **A public copy of the profile.** A Firestore read returns the whole document, so what other climbers may see lives in `perfiles/{uid}` and the private and server fields stay in `usuarios/{uid}`. Hiding fields on read is not possible.
- **The level is stored, not computed on every visit.** Each logbook change recomputes it (lib/nivel.js): the 10 hardest sends of the last 12 months, per modality, attempts with falls left out. One write per change instead of reading a whole logbook for every visitor.
- **The level is recomputed after the write, not in the same transaction.** Two climbs saved by the same climber at the same moment could leave it one step behind until the next change. Accepted: it only affects the climber's own number and the next log repairs it.
- **Turning a profile private keeps the followers already accepted**, as on Instagram: they were let in. New ones have to ask; the climber can remove anyone from the followers list.
- **Saved events are references, not copies.** A moved or cancelled event shows as the gym left it; one the gym removed is counted as "no longer published" instead of shown. Reading a calendar costs one read for the list plus one per gym and one per event, in a single `getAll`.
- **The personal calendar is private even on a public profile.** It says where and when a climber will be, which is more than a level or a logbook. It is shown only on `/perfil`.
- **The calendar feed link is a bearer token, stored as its SHA-256.** Calendar apps fetch feeds without cookies, so the token in the path is the only key. It is 32 random bytes, shown once; the database keeps only the hash, so a leaked database gives away no feed, and making a new link deletes the old hash in the same transaction. The response is `private, no-store` and `noindex`.
- **Gym feeds are public and cached** (`revalidate` 300 s), like the events themselves: a calendar app polling every few hours costs no Firestore reads.
- **Follows as two mirrored documents.** `seguidores` answers "who follows me" and `siguiendo` "whom do I follow" without a collection-group query; both are written in one batch, so they cannot disagree.
- **Two kinds of gym in one collection.** `tipo` separates real directory entries from demo gyms, so the map, the search and the rules treat them alike, while the zod schema rejects a directory gym that carries opening hours, services, an image or a capacity. The rule "no invented data on a real business" is in code, not only in a guideline.
- **Resets are events, written at publish time.** `renovaciones` is an append-only history: without Cloud Functions it cannot be rebuilt later from the current state of the walls. It stores the gym and sector names as they were at that moment, because the Radar lists resets from every gym with one collection-group query and must not read each gym to show its name.
- **Occupancy in day documents with hourly buckets.** One document per gym and day holds 24 small buckets, so an hourly update is one write and a 28-day history is 28 reads. `dentro` is a running total clamped between 0 and the capacity. A missed hour leaves an empty bucket, never a wrong one.
- **A daily summary instead of computing on every visit.** The quiet-hours chart reads one document (`aforoResumen/semanal`), recalculated once a day from the last 28 day documents.
- **Occupancy is server-only.** The browser never reads or writes it; the gym page reads it on the server with the Admin SDK and caches it for 5 minutes.
- **Subcollections under the gym** for sectors, routes, announcements, resets and occupancy. Rules then only need the gym id from the path, and deleting a gym cannot leave orphans.
- **Expiry with a TTL policy** on `avisos.caducaEn`, so old announcements delete themselves.
- **One name per field everywhere.** The first version mixed `userName` and `autorNombre`, `lat` and `latitud`, `mediaType` and `mediaTipo`; the zod schemas in `lib/schemas/` are now the single source of field names.
- **Coordinates as two numbers** (`lat`, `lng`) rather than a GeoPoint, so the same object works in the schema, the map and the migration without conversion.

## 5. Authentication and authorisation

### 5.1 Sign-in and session

1. The user signs in with email and password or with Google (Firebase Auth in the browser).
2. The browser sends the ID token to `POST /api/session`.
3. The server checks it with the Admin SDK (`verifyIdToken`, sign-in in the last 5 minutes only) and answers with a Firebase session cookie: `httpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, 5 days.
4. `proxy.js` reads the cookie on every request to `/admin/**`, `/admin-roco`, `/admin-roles`, `/admin-fotos`, `/seed`, `/perfil` and `/ajustes`, and redirects to `/login?next=<page>` if it is missing or invalid. It checks the signature, the expiry and the role the route needs (`lib/roles.js`), so a climber gets a real redirect from an admin page. Admin layouts check the role again together with revocation (`lib/session.js`), so the proxy is not the only gate.

   The server reads the service account from `GOOGLE_APPLICATION_CREDENTIALS` (path to the JSON, outside the repository) locally, and from `FIREBASE_SERVICE_ACCOUNT_BASE64` on Vercel.
5. `POST /api/session/logout` clears the cookie and revokes the user's refresh tokens.

Cross-site request forgery: `SameSite=Lax`, and every state-changing route handler and server action checks the `Origin` header.

Account protection:

- A password of at least 10 characters, checked by the registration form and by Firebase Auth if the plan offers a policy.
- Blocking a user disables the Auth account and revokes its tokens (`setUserBlocked`), so it cannot be bypassed from the browser.
- App Check with the reCAPTCHA v3 provider on Firestore, so only the real app can call the backend. The Enterprise provider needs billing.
- MFA with TOTP for staff accounts is optional. It needs Identity Platform, so it is a later step.

### 5.2 Roles

Roles are **custom claims** on the Firebase Auth user: `{ rol: "superadmin" }` or `{ rol: "staff", rocodromoId: "<id>" }`. Climbers have no claim.

- Only the server sets them (`setCustomUserClaims` in `lib/actions/roles.js`), from the superadmin's roles page, and writes an audit entry. It then revokes the user's tokens, so the change takes effect at once and the user signs in again. A superadmin cannot change their own role.
- Staff roles are given only for demo gyms until a real gym asks to manage its page.
- The first superadmin is created once with a script (`scripts/bootstrap-superadmin.mjs`) run locally with the Admin SDK.
- Claims travel inside the signed token, so rules and server code read them without an extra document read. That is cheaper than a `get()` on every rule and cannot be forged by the client.

### 5.3 Firestore rules and uploads

- Deny by default: no catch-all `allow`.
- Every `allow update` lists the fields that may change (`diff().affectedKeys().hasOnly([...])`).
- Types and sizes are validated: strings have a maximum length, and creation timestamps must equal `request.time`.
- `renovaciones`, `aforoDias`, `aforoResumen` and `auditoria` are never written from the browser.
- Until phase 5 moves CMS writes to server actions, staff write sectors, routes and announcements of their own gym from the browser, checked by their claim.
- Uploads: the route handler accepts `image/jpeg`, `image/png` and `image/webp` up to 2 MB, checks the file's real type from its first bytes, and stores it under the uploader's path (`usuarios/{uid}/...` or `rocodromos/{id}/...`).

### 5.4 Device ingestion

`POST /api/aforo` receives turnstile counts. In the demo the sender is a GitHub Actions job (`.github/workflows/aforo-simulado.yml`) that runs at minute 5 of every hour and plays the turnstile gateway with a realistic weekday and weekend curve plus noise (`scripts/simulate-turnstile.mjs`). Each run sends every hour of the day so far, not only the last one: scheduled runs are often late or skipped, and the running total starts at opening time, so a missing hour would leave the rest of the day too low. The counts are deterministic, so resending an hour changes nothing.

- **Authentication**: `Authorization: Bearer <AFORO_INGEST_SECRET>`, compared in constant time. The secret is a GitHub Actions secret and a Vercel environment variable, never in the repository. A real gym would get its own key per device.
- **Validation**: the body is checked with a zod schema (gym id, hour, entries and exits between 0 and 1,000); only gyms with `tipo: demo` and a capacity are accepted.
- **Write**: the endpoint groups the readings by gym and day, and one transaction per gym and day updates the buckets and the running total, however many hours it carries. About 24 calls and 50 writes a day for two demo gyms. After writing, it revalidates that gym's public page, so the new count shows on the next visit instead of after the five-minute cache.
- **Daily summary**: the first call after 03:00 (Europe/Madrid) recalculates `aforoResumen/semanal` from the last 28 day documents, about 56 reads and 2 writes a day.
- **Idempotent**: sending the same hour twice overwrites that bucket instead of adding to it, so a retried job cannot double-count.

## 6. Content management (Firestore as a CMS)

### 6.1 Editing

Gym content lives in Firestore and is edited from two dashboards that already exist and get reworked:

- **Staff dashboard** (`/admin/rocodromo`, was `/admin-roco`): the gym's own sectors, routes, announcements and photos, and the reset flow.
- **Superadmin dashboard** (`/admin`): gyms, staff assignments, user blocking and the audit log. The separate `/admin-roles` page is merged into it.

Role changes and blocking ask for confirmation, and a superadmin cannot remove their own role.

How an edit flows:

1. The form validates on the client with the same zod schema the server uses (`lib/schemas/`).
2. A server action checks the session cookie and the claim (`staff` of that gym, or `superadmin`), validates again, and writes with the Admin SDK.
3. The same write adds an `auditoria` entry with the before and after values.
4. Content has `estado: borrador | publicado`. Drafts can be previewed by staff and are invisible to everyone else. Announcements also have publish and expiry dates.
5. The action calls `revalidateTag` for the gym and for the Radar, so the public pages show the change at once.

**Publishing a reset** is one server action: it sets the sector back to `abierto` with `ultimaRenovacion`, publishes its new routes and appends a `renovaciones` entry, all in one batch with the audit entry.

### 6.2 Estimated occupancy on the gym page

Demo gym pages show "Aforo estimado · datos simulados": the people inside at the last hour against the capacity, and a weekday-by-hour heatmap of the average. Directory gyms show nothing about occupancy. The page never says "tiempo real".

## 7. Views

A review of every view (2026-12-08) found broken pages, duplicated code and accessibility gaps. This section sets what the views must look like after the redesign.

### 7.1 Route map

| Route | Who | Change |
|---|---|---|
| `/` | Everyone | The Radar: latest resets and events, map of every gym, stats strip (concept §6.1) |
| `/rocodromos` | Everyone | Fixed: the page loads its own data; search and filters by city and modality |
| `/rocodromos/[slug]` | Everyone | Server Component; `notFound()` for unknown gyms, `generateMetadata`; directory or demo layout (concept §6.2) |
| `/perfil` | Signed in | Own profile and logbook: one component instead of four near-identical views |
| `/ajustes` | Signed in | New: cookie choice, download my data, delete my account. Not built yet: download and delete live in "Tu cuenta" on `/perfil` (§8) |
| `/login`, `/registro`, `/recuperar-password` | Signed out | Accessible forms, loading state, no double submit, accept terms on sign-up |
| `/admin`, `/admin/rocodromo` | Claims only | §6 |
| `/privacidad`, `/cookies`, `/aviso-legal` | Everyone | §8 |
| `/comunidad`, `/partner-check`, `/mensajes`, `/notificaciones`, `/buscador-usuarios` | Removed | Concept §3 |
| `/seed`, `/admin-fotos`, `/admin-roles` | Removed | Seeding and one-off jobs move to `scripts/` |

### 7.2 Shared building blocks

- **One session provider.** `context/AuthContext` is the only provider, fed by the session and the claims, with one listener for the whole app.
- **Base components that pass their props through:** `Button` (`type`, `disabled`, `aria-*`), `Input` (`id`, `name`, `required`, `autoComplete`, a linked `label` and error text) and `Modal` (dialog semantics, `Escape`, focus trap and focus return).
- **One way to report results:** a toast region with `role="status"` for success and `role="alert"` for errors, and a confirmation dialog for every destructive action. No empty `catch {}`, no `alert()` or `confirm()`.
- **Every list has four states:** loading (skeleton), empty (with what to do next), error (with retry) and content. Every `onSnapshot` has an error callback.
- **Bounded queries:** the Radar, the logbook and the admin tables use `limit` and pagination.

### 7.3 Accessibility (WCAG 2.2 AA)

- A visible `:focus-visible` style everywhere; no `outline: none` without a replacement.
- Contrast: primary buttons move to `#2563eb` or darker with white text (at least 4.5:1), and icons to at least 3:1.
- Every icon-only button has an accessible name; switches have labels; clickable cards are links or buttons, not `div`s.
- Navigation uses `aria-current` for the active page and `aria-expanded` for the mobile menu; no button inside a link.
- The occupancy heatmap has a table alternative; colour is never the only signal.
- Targets of at least 24 by 24 CSS pixels, and headings in order on every page.

### 7.4 Fixes and content

- `/rocodromos` is fixed first.
- Copy in Spanish with sentence case ("Correo electrónico", not "Correo Electrónico"), one word for each idea ("escalador" for users), and no claims the app cannot back ("la red más grande de España", "aforo en tiempo real").
- Unused code is deleted: `SettingsDrawer`, `SectorCard`, `StatBadge`, `useActions`, `useSectores`, `useUserProfile`, `usePrivacyToggle` and the profile views for other users.
- Inline `style={{}}` moves to SCSS modules.

## 8. Privacy and cookies

The site is operated by an individual in the EU and its users are in Spain and the Netherlands, so the GDPR applies, along with the Spanish rules on cookies (LSSI art. 22.2 and the AEPD cookie guide).

| Cookie or storage | Purpose | Consent |
|---|---|---|
| `__session` | Keeps you signed in | Not needed: strictly necessary |
| `cookie-consent` | Remembers your cookie choice | Not needed: strictly necessary |
| Firebase Auth in IndexedDB | Signs you in on the client | Not needed: strictly necessary |
| OpenStreetMap tiles | Shows gym locations | Not needed: the tile server sets no cookies and stores nothing on the device. The privacy page lists it as a recipient of the IP address |
| Vercel Web Analytics | Anonymous visit counts | Not needed: no cookies and no personal data |

Pages and features:

- `/privacidad`: controller, data collected (account, profile, logbook, technical logs), purposes and legal bases (contract for the account, legitimate interest for the map tiles), processors (Google Firebase, Vercel including Vercel Blob), other recipients (the OpenStreetMap Foundation, which serves the map tiles), international transfers, retention, rights and how to exercise them, and the right to complain to the AEPD.
- `/cookies`: the table above and how to change the choice at any time (a link in the footer reopens the banner).
- `/aviso-legal`: who runs the site, the terms of use, where the gym directory data comes from and how a gym asks to be corrected or removed.
- Registration asks for explicit acceptance of the terms and the privacy policy, and stores the version and date accepted.
- In the profile ("Tu cuenta" on `/perfil`, 10-12-2026): **download my data** and **delete my account** (lib/server/cuenta.js, lib/actions/cuenta.js).
  - Download: `GET /perfil/exportar`, one JSON file with the Auth account, both profiles, the whole logbook, follows with names, saved events and the date of the calendar link. Never the link's hash. `private, no-store`.
  - Delete: needs the word BORRAR and a sign-in from the last 5 minutes. It revokes the sessions, deletes the follow mirrors in other accounts, the calendar hash, `perfiles/{uid}` and `usuarios/{uid}` with every subcollection (`recursiveDelete`), and only then the Auth user, so a failure half-way can be retried by signing in again (`/perfil` shows "Tu cuenta" even when the profile is gone). Requests that passed their session check before the revocation can still write, so the Firestore part runs a second time after the Auth user is deleted, and `seguir` writes nothing when the target's public profile no longer exists. It lands on `/cuenta-borrada`.
  - Staff and superadmin accounts cannot delete themselves: a gym, or the site, would be left without anyone to run it.
  - Kept on legitimate interest: `auditoria` entries with the uid as `actorUid` (staff) or `objetivoUid` (a role change or block by a superadmin), and `publicadaPor` on resets. The export includes the entries about the climber's own account, without who made them.
  - When avatar upload exists (Vercel Blob, §3), deletion must remove the file too.
- Occupancy data is aggregate counts per hour with no link to any person.

These texts are templates written by a developer, not legal advice. They are reviewed before going live.

## 9. Migration from the first version

The old project (`vertical-hub`, free plan, database `verticahub`) holds test data only. A read-only report (`scripts/inspect-old.mjs`, 2026-12-08) found 18 gyms, 352 sectors, 1,486 routes, 1 announcement, 51 ascents, 35 profiles and 39 Auth users, plus chats, posts and partner tickets. None of it is personal data of real people.

Decisions (owner, 2026-12-08):

- **Gyms**: the 18 old gyms used real names with invented content. They become **directory gyms** with only the facts verified on each gym's own website, and lose their sectors, routes and announcements. Only the 13 confirmed with high confidence and evidence that they operate are published; the other 5 could not be confirmed and are left out.
- **Demo gyms**: two gyms with fictional names (`demo-norte`, `demo-sur`) take the walls, routes and announcement of the two old gyms with most routes that match a wall: 68 walls and 210 routes. Reset history and 28 days of simulated occupancy are generated, with dates relative to the run date.
- **Not migrated**: user accounts, profiles and logbooks (owner's decision: test accounts are created fresh), chats and messages, posts, partner tickets, and the old images (gyms keep no photos; demo images are added in phase 8).

`scripts/migrate.mjs` runs locally with the Admin SDK and one service account key per project, passed by path in environment variables. It reads the old project, validates every new document with the zod schemas, and writes in batches of 400 only with `--apply`; every document has a fixed id, so a second run overwrites instead of duplicating. Run on 2026-12-08: 471 documents written and checked by count against the dry run.

## 10. Testing and CI

- **Rules tests** with `@firebase/rules-unit-testing` against the Firestore emulator (`npm run test:rules`; on Windows `scripts/test-rules.ps1`). Each rule gets a test that allows and one that denies, including the privilege escalation that existed before.
- **Unit tests** (Vitest) for the zod schemas, the occupancy maths, the migration transforms and the session helpers.
- **End-to-end smoke tests** (Playwright with axe) for sign-up, sign-in, logging a climb, a staff reset and the Radar, which also fail on WCAG violations.
- **GitHub Actions**: lint, unit tests, rules tests with the emulators, and build, on every push and pull request.

## 11. Decisions

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Scope | Gym hub: directory, resets, occupancy, logbook | Social network with chat | Chat and posts need moderation; structured gym content does not |
| Climbers (10-12-2026) | Follow (as on Strava): immediate on public profiles, a request on private ones; you see level, progress and logbook, nothing else | Mutual friendship, or no connections | Following shows progress with nothing to moderate, since nobody writes to anybody; privacy by default keeps the logbook closed until the climber opens it |
| Climber level | Average of the 10 hardest sends in 12 months, per modality | Average of every climb | Warm-ups would lower it, and logging less would raise it |
| Climber pages | Server Components reading with the Admin SDK, access decided in lib/conexiones.js | Client listeners under rules | Rules cannot hide fields, and access between climbers is easier to test as a pure function |
| Calendars | .ics feeds (RFC 5545) per gym and per climber, subscribed with webcal:// | Google Calendar API sync | No OAuth, works with every calendar app, and the server stays the only writer |
| Account deletion (10-12-2026) | Immediate, self-service, Firestore before Auth, recent sign-in required | A request by email, or a grace period | The privacy page promises it; immediate is simplest to explain and to test; the order keeps a failed deletion retryable |
| Gyms | Real directory with facts only, plus labelled demo gyms | Fictional gyms only, or real gyms with invented data | A real map is useful; invented data about a real business is a legal and reputation risk |
| Rendering | Next.js with a server on Vercel | Static export | `httpOnly` cookies, server-side role checks and device ingestion need a server |
| Public pages | Server Components with cache and `revalidateTag` | Real-time listeners for every visitor | Reads stay bounded on the free plan; staff still see live data in the CMS |
| Where roles live | Custom claims | A field in the profile | The client cannot write claims, and rules read them for free |
| Session | Firebase session cookie | ID token in the browser only | The server can protect pages and revoke sessions |
| Gym content writes | Server actions with the Admin SDK | Direct client writes under rules | One place for validation, the audit log and cache revalidation |
| Occupancy | Hourly buckets from an authenticated endpoint, simulated feed, daily summary | A counter typed by staff, or per-event writes in real time | Honest about the source, about 50 writes a day, and the same endpoint would take a real turnstile |
| Simulator host | GitHub Actions schedule | Vercel Cron | Vercel Hobby cron runs at most once a day; Actions is free for this volume |
| File storage | Vercel Blob on Hobby | Firebase Storage | Storage needs Blaze; Hobby has no billing, so there is no surprise cost |
| Map | Leaflet with OpenStreetMap tiles | Google Maps | Google Maps needs a billing account, which would move the Firebase project to Blaze; OpenStreetMap needs no key and sets no cookies |
| Billing | Spark and Hobby, no payment method | Blaze with a budget alert | A budget alert only warns; with no payment method, a traffic spike pauses the site instead of costing money |
| Project | New project, Firestore in `europe-west4` | Reuse the old one | Data residency in the EU and a clean security baseline |

## 12. Open points

- Spark limits: 50,000 document reads and 20,000 writes a day. Cached public pages and the hourly feed keep the app far below them; to be measured after launch.
- Vercel Blob limits on Hobby, and whether App Check with reCAPTCHA v3 needs billing.
- Scheduled GitHub Actions can start late and are disabled after 60 days without repository activity.
- A legal read of the directory (facts from the gyms' own websites, with source and removal on request) before launch.
- Google sign-in: included by default; remove it if it is not wanted.
- MFA for staff: after the first public version.

## 13. Plan

1. This document. Done.
2. New Firebase project, Auth providers and the `(default)` Firestore database in `europe-west4`. Done.
3. Session cookies, `proxy.js`, custom claims and the bootstrap script. Done.
4. New data model, rules, rules tests and the migration from the old project, including the verified directory and the demo gyms.
5. Estimated occupancy: ingestion endpoint, simulator, daily summary. Radar and gym page as Server Components.
6. Content management: server actions, the reset flow, drafts and audit log.
7. Views: shared building blocks, the route map, accessibility and copy (§7).
8. Privacy: policy pages, cookie banner, data export and account deletion. Data export and account deletion done (10-12-2026), tests on the emulator in tests/rules/cuenta-servidor.test.js; Firebase Auth is mocked there, so deleting the Auth user is pending a live check. Still pending in this step: `/cookies`, `/aviso-legal` and accepting the terms on sign-up.
9. Deployment on Vercel with the environment variables, the GitHub Actions secrets and the domain authorised in Firebase Auth.
10. Case study on the portfolio site and an entry in the CV.
11. Climbers (10-12-2026): logbook with level, editable public profile, follows and search (`/perfil`, `/escaladores`, `/escaladores/[uid]`, "Apuntar" on each route of a gym page). Tests: tests/nivel.test.js, tests/conexiones.test.js and, on the emulator, tests/rules/escaladores-servidor.test.js. Pending: a live check signed in and avatar upload (Vercel Blob, §3). Follows are in the data export and the account deletion (§8).
12. Calendars (10-12-2026): month view and a subscribable feed on each gym page (`/feeds/rocodromos/[id]/eventos.ics`), "Guardar en mi calendario" on each event, "Mi calendario" on `/perfil` with a private feed link (`/feeds/mi-calendario/[token]/eventos.ics`). Feeds live under `/feeds/`: an `.ics` route inside `rocodromos/[id]` made `next dev` answer 404 for the sibling event pages. Tests: tests/eventos.test.js and, on the emulator, tests/rules/calendario-servidor.test.js. Pending: a live check signed in. Saved events and the feed link are in the data export and the account deletion (§8).
