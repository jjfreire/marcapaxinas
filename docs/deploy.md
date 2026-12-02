# Deploying marcapaxinas

One deployment is one club. Pick one setup:

- **Docker + SQLite file**: a Raspberry Pi or old PC at home (reach it from outside with Cloudflare Tunnel) or any VPS. The database is one file you back up.
- **Vercel + Turso**: serverless, free tiers, nothing to keep running. The database lives in Turso (hosted SQLite).

Either way the only configuration is:

| Variable | Docker | Vercel + Turso |
|---|---|---|
| `INVITE_CODE` | in `.env` (required) | in Vercel (required) |
| `DATABASE_URL` | set by the image: `file:/app/data/marcapaxinas.db` | the Turso URL, `libsql://…` |
| `DATABASE_AUTH_TOKEN` | not used | the Turso token |

No email, no other services. Push notifications need no keys either: the app generates its VAPID keys the first time they're needed and keeps them in the database.

Both setups need **HTTPS**: the session cookie is `Secure`, so over plain `http://` (anything but `localhost`) nobody stays logged in, and phones only install the app (PWA), receive pushes and copy links over HTTPS. Vercel gives you HTTPS; at home or on a VPS see below.

## Before you start: the invite code

Anyone with the link `https://<your-address>/join/<INVITE_CODE>` can join the club, so make it long and random:

```sh
openssl rand -hex 16
```

To lock new people out later, change it and redeploy (on Docker, edit `.env` and run `docker compose up -d` again); members already in keep their sessions.

## Docker

```sh
git clone https://github.com/jjfreire/marcapaxinas.git
cd marcapaxinas
cp .env.example .env      # set INVITE_CODE
docker compose up -d
```

- The app listens on port 3000. The database is `./data/marcapaxinas.db` (the `data/` folder next to `docker-compose.yml`, mounted into the container); migrations run on every start.
- **Create the club**: open `https://<your-address>/join/<INVITE_CODE>`. The first person to join names the club and becomes its admin. Send the same link to everyone else.
- **Back up the whole `data/` folder** (the database uses write-ahead logging, so the `-wal` and `-shm` files next to it matter while it runs). Copy it with the container stopped, or use `sqlite3 data/marcapaxinas.db ".backup backup.db"`.
- **HTTPS** (required, see above): at home, [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) gives you an HTTPS address without opening ports: create a tunnel in the Cloudflare dashboard, run its `cloudflared` connector on the same machine, and add a public hostname pointing at `http://localhost:3000`. On a VPS, put Caddy or another reverse proxy with a certificate in front of port 3000.
- **Daily job**: nothing to set up. The server checks every 10 minutes by itself for reminders and vote deadlines (`instrumentation.ts`).
- **Updating**: `git pull && docker compose up -d --build`. The new image applies any new migrations when it starts; back up `data/` first.

## Vercel + Turso

Free on both Hobby plans for a club of friends. You need a GitHub account with this repository (yours or a fork), a [Vercel](https://vercel.com) account and a [Turso](https://turso.tech) account (you can sign up to both with GitHub).

### 1. The database (Turso)

In the Turso dashboard, **Create database**:

- **Name**: anything, e.g. `marcapaxinas`.
- **Region**: close to your members (for a club in Spain: Ireland or Frankfurt). You'll put the app in the same region below. Every page talks to the database, so a database far from the app makes every page slow.

Then, on the database's page:

- Copy its **URL** (`libsql://marcapaxinas-<you>.turso.io`): that's `DATABASE_URL`.
- **Create token** (read and write, no expiry): that's `DATABASE_AUTH_TOKEN`. Keep it secret; anyone with it can read and change the club's data.

With the CLI instead: `turso db create marcapaxinas --location fra`, `turso db show marcapaxinas --url`, `turso db tokens create marcapaxinas`.

### 2. The app (Vercel)

In Vercel, **Add New… → Project**, import the repository. Before deploying:

- **Project name**: it becomes the address, `<name>.vercel.app` (e.g. `osdomartes.vercel.app`). You can rename it later; the old address stops working.
- **Environment Variables**, for **Production only** (so preview deployments of other branches can't touch the club's data):
  - `DATABASE_URL` = the Turso URL
  - `DATABASE_AUTH_TOKEN` = the token
  - `INVITE_CODE` = your random code
- Leave the build settings as they are: the repository's `vercel-build` script applies the database migrations and then builds, on every deploy.

Deploy. Then, in **Settings → Functions → Function Region**, pick the region of your Turso database and redeploy once. Turso's region is in the database URL: `aws-eu-west-1` is Ireland, so Vercel's Dublin (`dub1`); `aws-eu-central-1` is Frankfurt (`fra1`).

### 3. Create the club

Open `https://<name>.vercel.app/join/<INVITE_CODE>`. The first person to join names the club and becomes its admin. Send the same link to everyone else.

### Updating

Every push to the repository's main branch deploys again, migrations included (`vercel-build` in `package.json` runs `scripts/migrate.mjs` before `next build`). On a fork, sync it with this repository on GitHub (**Sync fork**) to get a new version.

### Daily job

`vercel.json` declares a cron that calls `/api/cron` once a day; Vercel picks it up on deploy, nothing to configure (see Notifications below).

### Backups

Turso keeps the data; back it up now and then with `turso db shell marcapaxinas .dump > backup.sql` (restore into a new database with `turso db shell <new-db> < backup.sql`).

### A custom domain (optional)

In Vercel, **Settings → Domains**, add yours and follow the DNS instructions. Nothing in the app needs to change.

## If you modify it

marcapaxinas is AGPL-3.0-or-later: whoever uses a modified version over the network must be offered its source. The app links to its source code from **Me** and the public landing page, using `SOURCE_URL` in `lib/source.ts`. If you change the code, point that at your fork (with your changes pushed) before deploying. Running it unmodified needs nothing.

## Recovering a lost login

If someone loses their browser cookies on their only device (including the sole admin), whoever hosts the instance can issue a 15-minute, one-time login link from the CLI.

- **Docker**:

  ```sh
  docker compose exec marcapaxinas node scripts/login-link.mjs "Name"
  ```

- **Vercel + Turso** (from your local clone, using the production database credentials):

  ```sh
  DATABASE_URL=libsql://... DATABASE_AUTH_TOKEN=... pnpm login-link "Name"
  ```

Run the command without arguments to list active members with their UUIDs, avatars, join dates and current books. If two members share a name, the command prints the matching members and asks you to re-run with the exact UUID. The command prints a path, `/<locale>/login/<token>`: put your address in front (`https://<your-address>/es/login/…`) and send it to that person. Opening it shows a button that logs them in on that device.

## Notifications

Notifications need nothing set up. Every member sees them in the bell at the top right; whoever wants them on their phone turns them on in **Me → Notifications on this device** (with a button that sends a test). They travel through each browser's own push service (Google, Apple, Mozilla), encrypted with keys the app generates the first time and keeps in the database.

- **iPhone**: only with the app installed (Safari, Share → Add to Home Screen, iOS 16.4 or later), turned on from inside the installed app.
- **Reminders** (the meetup is today, a vote closes tomorrow, a week without news) go out in the morning, from about 10:00 in the club's time zone (Club → settings). On **Vercel**, `vercel.json` runs `/api/cron` once a day (09:00 UTC, which is 10:00 or 11:00 in Galicia; Vercel Hobby allows one cron a day); in a club far west of that, where it's still before 10:00 then, the first visit after 10:00 sends them. On **Docker**, the server checks every 10 minutes by itself. Opening the app also sends anything due.
- Push needs the app served over **HTTPS** (Vercel, or a Cloudflare Tunnel at home), like the rest of the app in production.

