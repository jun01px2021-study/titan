# Staff two-step sign-in

Every staff account (moderator, admin, owner) needs an authenticator app or a
passkey on top of the Steam sign-in (#484). The API server decides: until a
session has passed the second step, it counts as a player's session on every
route. Players are not asked.

- What staff set up is at `/settings/security`.
- Critical actions ask again, then stay quiet for 30 minutes on that session.
  Role changes and two-step resets ask every time. The list is
  `apps/server/src/lib/critical-actions.ts`; a new staff route counts as
  critical until it is listed as routine.
- It covers the website and the API. Rights inside the game follow the Steam
  account itself. If somebody's Steam account is taken over, remove their role
  on the Team page first: that takes their game rights away too.
- Once the deadline has passed, a Steam sign-in alone cannot set up the first
  method. That needs an open setup time: 3 days from a new staff role, from an
  owner's reset or "Allow two-step setup" on the Team page, or from the server
  step below. Somebody who removes their own last method has 60 minutes.
- Automated jobs use their own keys (`JOBS_SECRET`, game server tokens, the
  trade bot's signature) and are never asked.

## Lost phone

1. Use one of the ten recovery codes in the "Confirm it's you" window, then
   add a new method and make new codes.
2. No codes left: an owner opens the Team page and resets the person's
   two-step sign-in with a reason, after checking that it is really them. The
   person is signed out everywhere and has 3 days to set it up again.
3. An owner lost everything: use the server step below. The site cannot reset
   an owner, so one stolen owner session cannot lock out another owner. That
   stays so for 7 days after somebody stops being an owner.

## The server step (works for the only owner)

Run it in a container of its own, made from the API service: it gets the same
settings and its own memory. Never use `docker exec` in the running API
container: a second program there can push it over its memory limit, and the
site goes down. Run it in the folder of the server's `docker-compose.yml`.
Without `--write` it only says what it would do.

```sh
two_step() { docker compose run --rm --no-deps -T api bun dist/two-step.mjs "$@"; }
two_step
two_step --reset <SteamID64> --reason "lost phone"
two_step --reset <SteamID64> --reason "lost phone" --write
```

It also works for an owner who missed the deadline and never had a second
step. After the reset, sign in with Steam in the next 3 days and set up a new
method within 10 minutes of signing in. The reset is written to the staff log.

If the second step itself is broken, switch the rule off for everyone. What
people set up stays, and the servers follow within 30 seconds.

```sh
two_step --off --write
```

## Changing `BETTER_AUTH_SECRET`

Authenticator keys and recovery codes are stored encrypted with a key made
from `BETTER_AUTH_SECRET`. After a new secret they stop working; passkeys
keep working. Before you change it, make sure every owner has a passkey. If
nobody can confirm any more, use the server step above: switch the rule off,
reset the accounts that need it, switch it on again.

## Switching the rule on

Every owner sets up a second step first; the status warns while none has. It
also counts owner roles that end on a date: the only owner's must not.

```sh
two_step --start --write
```

This gives everyone who is staff at that moment three days and sends them a
message. Anyone who becomes staff later sets it up before their first staff
page. Move the deadline with `--enforce-at <date>` or `--enforce-at now`.
After a move to a later date, somebody whose own 3 days ran out before has no
"Allow two-step setup" button until that date: use `--reset` for them.
