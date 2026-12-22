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
- Automated jobs use their own keys (`JOBS_SECRET`, game server tokens, the
  trade bot's signature) and are never asked.

## Lost phone

1. Use one of the ten recovery codes in the "Confirm it's you" window, then
   add a new method and make new codes.
2. No codes left: an owner opens the Team page and resets the person's
   two-step sign-in with a reason. The person is signed out everywhere and
   sets it up again at the next sign-in.
3. An owner lost everything: use the server step below. The site cannot reset
   an owner, so one stolen owner session cannot lock out another owner.

## The server step (works for the only owner)

Run it in the API server's container, where the database address is already
set. Without `--write` it only says what it would do.

```sh
env-from-files bun dist/two-step.mjs
env-from-files bun dist/two-step.mjs --reset <SteamID64> --reason "lost phone"
env-from-files bun dist/two-step.mjs --reset <SteamID64> --reason "lost phone" --write
```

After the reset, sign in with Steam and set up a new method within 10 minutes
of signing in. The reset is written to the staff log.

If the second step itself is broken, switch the rule off for everyone. What
people set up stays, and the servers follow within 30 seconds.

```sh
env-from-files bun dist/two-step.mjs --off --write
```

## Switching the rule on

```sh
env-from-files bun dist/two-step.mjs --start --write
```

This gives everyone who is staff at that moment three days and sends them a
message. Anyone who becomes staff later sets it up before their first staff
page. Move the deadline with `--enforce-at <date>` or `--enforce-at now`.
