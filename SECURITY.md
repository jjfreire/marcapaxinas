# Security

## Reporting a vulnerability

Please report vulnerabilities privately, through GitHub's private vulnerability reporting: the repository's **Security** tab → **Report a vulnerability**. Don't open a public issue for them.

Include what you found, how to reproduce it, and what it lets someone do. You'll get an answer as soon as the maintainer can; this is a small volunteer project, so please allow some days.

## Supported versions

Only `main` is supported. There are no release branches: fixes land on `main`, and self-hosters update by pulling it (see [docs/deploy.md](docs/deploy.md)).

## Scope

Besides the usual (authentication, sessions and one-time login links, authorization of admin actions, injection, cross-site issues), marcapaxinas has one rule of its own that counts as security:

- **Spoilers are filtered on the server.** Anything written about a book is anchored to a position, and a member must only receive what lies at or before their own progress in that book. If content past a member's progress (a note, reply, character take, quote, or a deleted note's text) reaches their browser in any way, including page props, API responses, notifications or counts that reveal text, that is a security bug. Please report it the same way.

Out of scope: anything that requires the instance's `INVITE_CODE` to be public by the host's choice, the host's own access to their database, and denial of service against a self-hosted instance.
