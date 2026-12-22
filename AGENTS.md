# Agent notes

Start with [CONTRIBUTING.md](CONTRIBUTING.md): conventions, checks and the
file length rule. Each app may add its own AGENTS.md (apps/web has one for
its Next.js version).

Pushing to main: `bun install` once so the Husky hooks run. The pre-push hook
(`bun run check:push`) catches Biome, file-length and type errors in seconds;
never skip it with `--no-verify`. A red main blocks every deploy.
It also refuses a push that puts files back to how they were before a recent
commit on main: build your commit again on the new `origin/main`, or add
`Reverts: <sha>` to its message when you mean it.

## Browser support

This project's Baseline target is Baseline Widely available. apps/web
declares it as its browserslist (`baseline widely available`), so the build
targets the same browsers the code assumes.
Features newer than that (interpolate-size, field-sizing and the like) are
progressive enhancement only, with a working fallback.
