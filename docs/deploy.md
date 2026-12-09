# Deploying marcapaxinas

Each installation serves one club. There are two supported setups:

- Docker with a SQLite file, on a machine you control: a Raspberry Pi or an old PC at home, or a VPS. The whole database is one file you can copy.
- Vercel with Turso, both on their free plans. Vercel runs the app and Turso keeps the database, so there is no machine to look after.

The app reads these environment variables and needs no other service, email server included:

| Variable | Docker | Vercel + Turso |
|---|---|---|
| `INVITE_CODE` | in `.env`, required | in Vercel, required |
| `DATABASE_URL` | set by the image to `file:/app/data/marcapaxinas.db` | the Turso URL, `libsql://…` |
| `DATABASE_AUTH_TOKEN` | not used | the Turso token |
| `CRON_SECRET` | not used | optional, recommended: see [Scheduled tasks](#scheduled-tasks-1) |

Push notifications don't need keys from you. The app generates its VAPID keys the first time it sends one and stores them in the database.

You need HTTPS in both setups. The session cookie is marked `Secure`, so over plain `http://` on anything other than `localhost` nobody stays logged in. Phones also refuse to install the app, receive notifications or copy links without HTTPS. Vercel provides it; for Docker, see below.

## The invite code

Anyone who has the link `https://<your address>/join/<INVITE_CODE>` can join the club, so use a long random code, **at least 16 characters**:

```sh
openssl rand -hex 16
```

A shorter `INVITE_CODE` doesn't work as an invite: the join page says the link isn't valid.

`INVITE_CODE` is only the first code. The app replaces it with a new random one whenever an admin removes someone from the club (so they can't come back with the link they had), and when an admin chooses Change the link in Club → Invite. From then on the link shown there is the one that works, and `INVITE_CODE` no longer does. Members who already joined keep their sessions.

> **Updating from a version before this one?** If your `INVITE_CODE` is shorter than 16 characters, new people can't join after the update. Set a longer one (and redeploy, or `docker compose up -d` on Docker), or open Club → Invite as an admin and choose Create a link (it shows there while there is no valid code).

## Docker

```sh
git clone https://github.com/jjfreire/marcapaxinas.git
cd marcapaxinas
cp .env.example .env      # set INVITE_CODE
docker compose up -d
```

The app listens on port 3000 of this machine only (`127.0.0.1`): the HTTPS proxy or tunnel below reaches it there. To open it to your network without one, change the port in `docker-compose.yml` to `"3000:3000"`. Docker keeps at most 30 MB of its logs. The database lives in `./data/marcapaxinas.db`, in the `data/` folder next to `docker-compose.yml`, which is mounted into the container (Docker creates it on the first start, and the container makes it its own). Migrations run every time the container starts. The app runs as the image's `node` user (uid 1000), so on the host the database files belong to uid 1000.

To create the club, open `https://<your address>/join/<INVITE_CODE>`. The first person to join names the club and becomes its admin. Everyone else joins with the same link.

### HTTPS

At home, [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) gives you an HTTPS address without opening ports on your router. Create a tunnel in the Cloudflare dashboard, run its `cloudflared` connector on the same machine, and add a public hostname that points at `http://localhost:3000`.

On a VPS, put Caddy or another reverse proxy with a certificate in front of port 3000.

### Backups

The database runs in write-ahead logging mode, so while it's running the `-wal` and `-shm` files next to it hold recent changes: copying `marcapaxinas.db` alone can miss them. Take a consistent copy while it runs (no `sqlite3` needed on the host):

```sh
docker compose exec -u node marcapaxinas node scripts/backup.mjs
```

It writes `data/backup-<date>.db`, a single file with everything. Copy it somewhere else (another disk, another machine). Or stop the container and copy the whole `data/` folder.

To restore a backup:

```sh
docker compose down
mv data/marcapaxinas.db data/marcapaxinas.db.old
rm -f data/marcapaxinas.db-wal data/marcapaxinas.db-shm
cp backup-<date>.db data/marcapaxinas.db
docker compose up -d
```

### Scheduled tasks

Reminders and vote deadlines need no cron on Docker. The server checks every 10 minutes (`instrumentation.ts`).

### Updating

Back up `data/` first, then:

```sh
git pull && docker compose up -d --build
```

The new image applies any new migrations when it starts.

## Vercel + Turso

Both free plans are enough for a club of friends. You need a GitHub account with this repository or a fork of it, plus accounts on [Vercel](https://vercel.com) and [Turso](https://turso.tech). Both let you sign up with GitHub.

### 1. Create the database in Turso

In the Turso dashboard, choose Create database:

- Name: anything, for example `marcapaxinas`.
- Region: the one closest to your members, for example Ireland or Frankfurt for a club in Spain. Every page queries the database, so the app has to run in the same region or each page waits on the round trip. You'll set the app's region in step 2.

On the database's page:

- Copy the URL (`libsql://marcapaxinas-<you>.turso.io`). It goes in `DATABASE_URL`.
- Create a token with read and write access and no expiry. It goes in `DATABASE_AUTH_TOKEN`. Anyone with this token can read and change the club's data, so keep it private.

With the Turso CLI the same steps are `turso db create marcapaxinas --location fra`, `turso db show marcapaxinas --url` and `turso db tokens create marcapaxinas`.

### 2. Deploy the app on Vercel

In Vercel, choose Add New… → Project and import the repository. Before the first deploy:

- Project name: it becomes the address, `<name>.vercel.app`. If you rename the project later, the old address stops working.
- Environment variables, for the Production environment only: `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `INVITE_CODE` and, recommended, `CRON_SECRET` (see Scheduled tasks below). Keeping them out of Preview means a build of another branch or a pull request never sees the club's database. Later they're in Settings → Environment Variables; a change there takes effect with the next deployment (Deployments → ⋯ → Redeploy, or the next push).
- Build settings: leave them as they are. The repository's `vercel-build` script builds the app and then runs the migrations against the database.

Deploy, then go to Settings → Functions → Function Region, pick the region of your Turso database and redeploy once. The Turso region appears in the database URL: `aws-eu-west-1` is Ireland, which matches Vercel's Dublin (`dub1`), and `aws-eu-central-1` is Frankfurt (`fra1`).

Two settings worth checking once the project exists:

- Settings → Build and Deployment → Ignored Build Step: choose "Only build production". Branches and pull requests (including Dependabot's) then don't produce deployments, and the GitHub CI still tests them.
- Settings → Git → Git Fork Protection: keep it enabled, which is the default. A pull request from a fork then waits for your approval before Vercel builds it.

### 3. Create the club

Open `https://<name>.vercel.app/join/<INVITE_CODE>`. The first person to join names the club and becomes its admin. Everyone else joins with the same link.

Deleting a book or a character relies on the database's foreign keys. They are expected to be on in Turso; `turso db shell marcapaxinas "PRAGMA foreign_keys"` (or the same query in the database's SQL editor on the Turso website) should print `1`. The daily task checks too, and logs `PRAGMA foreign_keys is off` in Vercel's logs if not.

### Updating

Each push to the main branch deploys again and applies new migrations (`vercel-build` runs `next build`, then `scripts/migrate.mjs`: the build never reads the database, so a build that fails leaves it as it was). The new deployment goes live once both are done. If you deploy a fork, use Sync fork on GitHub to bring in a new version.

### Scheduled tasks

`vercel.json` declares a daily cron that calls `/api/cron`. Vercel registers it on deploy; Settings → Cron Jobs shows it and can run it by hand. See Notifications below for the timing.

`/api/cron` sends the day's reminders and moves votes to their next phase. Running it more often than needed does no harm (nothing is sent twice), but anyone who knows the address can call it. Two ways to run it:

- **With `CRON_SECRET` (recommended).** Add a `CRON_SECRET` environment variable in Vercel with a long random value, for example the output of `openssl rand -hex 32`. Vercel sends it with its own cron calls by itself (`Authorization: Bearer <CRON_SECRET>`) and the app reads the same variable to check it (`app/api/cron/route.ts`), so there's nothing else to set up and no need to keep a copy: if it's lost, set a new one. Any other call gets `401 Unauthorized`.
- **Without it.** Anyone can call `/api/cron`, but it runs at most once every 5 minutes; calls in between answer without doing anything.

Outside Vercel the address answers `404 Not Found`, unless you set `CRON_SECRET` to call it from a scheduler of your own (with the header `Authorization: Bearer <CRON_SECRET>`). Docker doesn't need it: the server runs the same checks by itself.

### Backups

Turso stores the data. To keep your own copy:

```sh
turso db shell marcapaxinas .dump > backup.sql
```

To restore, create a new database and load the dump into it with `turso db shell <new database> < backup.sql`.

### Your own domain

Optional. In Vercel, go to Settings → Domains, add the domain and follow the DNS instructions. The app needs no change.

## If you modify it

marcapaxinas is licensed under the AGPL-3.0-or-later. If you run a modified version for other people, you have to offer them its source. The app links to its source code from the Me page and the welcome page through `SOURCE_URL` in `lib/source.ts`. Before deploying your changes, push them to your fork and point `SOURCE_URL` at it. Running the code unmodified needs nothing.

## Recovering a lost login

If someone clears their browser data on their only device, or the club's only admin does, whoever runs the installation can create a one-time login link that lasts 15 minutes:

- Docker:

  ```sh
  docker compose exec -u node marcapaxinas node scripts/login-link.mjs "Name"
  ```

- Vercel + Turso, from a local clone with the production database credentials:

  ```sh
  DATABASE_URL=libsql://... DATABASE_AUTH_TOKEN=... pnpm login-link "Name"
  ```

Without arguments, the command lists the active members with their UUIDs, avatars, join dates and current books. If two members share a name, it lists both and asks you to run it again with the right UUID.

The command prints a path like `/<locale>/login/<token>`. Put your address in front of it (`https://<your address>/es/login/…`) and send the result to that person. The link opens a page with a button that logs them in on that device.

## Notifications

Every member sees notifications in the bell at the top right. To also get them on a phone, each member turns them on in Me → Notifications on this device, which has a button to send a test. They travel through each browser's own push service (Google, Apple or Mozilla), encrypted with the keys the app keeps in its database. A notification carries a short message, never what someone wrote.

- iPhone: notifications only work with the app installed (in Safari, Share → Add to Home Screen, iOS 16.4 or later) and turned on from inside it.
- Reminders (the meetup is today, a vote closes tomorrow, a quiet week) go out in the morning, from about 10:00 in the club's time zone, which admins set in Club → Settings.
  - On Vercel, the free plan allows one cron a day, set to 09:00 UTC (10:00 or 11:00 in Spain). If 09:00 UTC is still before 10:00 in your club's time zone, the reminders go out with the first visit after 10:00.
  - On Docker, the server checks every 10 minutes.
  - On both, opening the app also sends anything that's due.
