#!/bin/sh
# The container's entry point. It starts as root only to make /app/data
# and what's in it the app's: a folder Docker creates for a bind mount
# (./data, when it didn't exist yet) belongs to root, and so does a backup
# restored by root (docs/deploy.md); the app couldn't write to either.
# Then it runs again as `node`, migrates and starts the app with exec, so
# Node is PID 1 and gets `docker stop`'s SIGTERM itself.
set -e
if [ "$(id -u)" = "0" ]; then
  chown -R node:node /app/data
  exec setpriv --reuid=node --regid=node --init-groups --no-new-privs sh "$0" "$@"
fi
node scripts/migrate.mjs
exec node_modules/.bin/next start
