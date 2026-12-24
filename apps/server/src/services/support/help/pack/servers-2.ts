// Help center pack: Servers & Maps (part 2 of 2). See ./types for how to edit.
import type { HelpPackArticle } from "./types";

export const servers2Articles: HelpPackArticle[] = [
	{
		category: "servers",
		content: `Type \`!version\` (or \`!v\`) in chat on any Titan server. The server replies in one line: the build it is running and whether a newer one is out.

The game description in the Steam server browser no longer shows a version number. It shows the server's game mode instead.

## What \`!version\` tells you

| Reply | Meaning |
| --- | --- |
| **Server version 3.2.1.681 (1a2b3c4d, 23 Dec), up to date.** | The version this server runs, with its code revision and release day in brackets. Nothing newer is out. |
| **Server version 3.2.1.677 (5e6f7a8b), 4 builds behind. Newest is 3.2.1.681 (1a2b3c4d, 23 Dec). It loads by itself at the next map change.** | How far behind this server is, and the newest version. The update is already on the server and starts with the next map. See [This server is running an older Titan version](/help/article/4). |
| **... It is not installed on this server yet.** | An update is out, but this server has not downloaded it yet. |
| **..., newer than the released 3.2.1.681 (1a2b3c4d, 23 Dec).** | The server is testing a build that is not out yet. There is nothing to install. |
| **..., development build.** | The server is testing a build. |
| **..., checking for updates.** | The server has not heard about the latest build yet. Try again in a minute. |

You can also type the command in the developer console as \`sm_version\`.

## What the game description shows

The game description column in the server browser shows the server's game mode. Wave-based modes add the current wave, for example **(Wave 3/7)**, and servers that rotate several modes add **(Multi-Mod)**.

Related: [What do the numbers in a Titan version mean?](/help/article/2)
`,
		featured: false,
		legacy: true,
		number: 3,
		revised: "2026-12-24T04:15:00.000Z",
		slug: "servers-version-in-game-description",
		title: "How do I check which Titan version a server runs?",
	},
	{
		category: "servers",
		content: `A Titan version is read from left to right as **major.minor.revision**, with an optional fourth number, the **build**: **major.minor.revision.build**.

| Part | Example | What it means |
| --- | --- | --- |
| Major | **2**.1.100 | A new generation of Titan. It changes rarely. |
| Minor | 2.**1**.100 | A big update within that generation. |
| Revision | 2.1.**100** | A patch. Patch notes are numbered this way, for example Patch 2.1.100. |
| Build | 2.1.100.**4** | A smaller server build inside a patch. It goes up as changes are deployed. |

## How versions are compared

When a server checks for updates, it compares the numbers one part at a time, starting with the major number. A higher number in an earlier part always wins, so 2.2.0 is newer than 2.1.100.

## Development builds

A version with a word after the numbers, such as \`-dev\`, is a development build used for testing. A server running one tells you so when you type \`!version\`, and it goes back to the stable build at the next map change.

Related: [How do I check which version a server runs?](/help/article/3) and the [patch notes](/updates/patches).
`,
		featured: false,
		legacy: true,
		number: 2,
		revised: "2026-12-12T15:30:00.000Z",
		slug: "servers-version-numbers",
		title: "What do the numbers in a Titan version mean?",
	},
	{
		category: "servers",
		content: `New updates are on [GitHub](https://github.com/titantf/titan/releases). Notes from before Titan 3 are in the [Patch notes](/updates/patches) archive on this site.

## Finding an old patch

1. Open [Patch notes](/updates/patches).
2. Pick a patch card. Each card shows the patch number and, when it has one, its name.
3. Read the full notes on the patch's own page. Use the links at the bottom to step to the previous or next patch.

You can also open a patch directly by its number: \`/patches/2.1.100\` opens Patch 2.1.100.

The archive is read-only: old comments stay, and new comments are closed.

## Before version 2.1

Patch notes from before version 2.1 were posted in the Titan Steam group. Press **Before 2.1** at the top of the archive, or open the [Steam group discussions](https://steamcommunity.com/groups/titantf/discussions).

Related: [What do the numbers in a Titan version mean?](/help/article/2) and [How do I follow new updates?](/help/article/114)
`,
		featured: false,
		legacy: true,
		number: 5,
		revised: "2026-12-22T12:00:00.000Z",
		slug: "servers-where-are-patch-notes",
		title: "Where can I find the patch notes?",
	},
];
