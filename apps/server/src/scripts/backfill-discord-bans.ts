/**
 * Discord ban sync backfill (#1361): one pass of the titan.tf <-> community
 * Discord ban sync (services/discord-bans/sync.ts) over every existing ban,
 * with no cap on Discord writes. Global site bans of linked accounts go to
 * Discord, Discord bans of linked accounts come to the site.
 *   bun run --cwd apps/server discord-bans:backfill            dry run: counts only
 *   bun run --cwd apps/server discord-bans:backfill --write    bans and unbans
 * In the server image: env-from-files bun dist/backfill-discord-bans.mjs [--write]
 * Needs DISCORD_BOT_TOKEN (or DISCORD_BOT_TOKEN_FILE) and
 * DISCORD_COMMUNITY_GUILD_ID (or DISCORD_GUILD_ID). Safe to rerun: a pass
 * only does what the two sides still disagree on, and the API's job does the
 * same every two minutes once those are set on it.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { banSyncConfig } from "../services/discord-bans/rest";
import { syncDiscordBans } from "../services/discord-bans/sync";
import { botToken } from "../services/discord-feeds/bot";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

const file = process.env.DISCORD_BOT_TOKEN_FILE;
const fileToken = file && existsSync(file) ? readFileSync(file, "utf8") : "";
const config = banSyncConfig(
	process.env,
	botToken({ DISCORD_BOT_TOKEN: fileToken })
);
if (!config) {
	console.error(
		"backfill-discord-bans: needs DISCORD_BOT_TOKEN and DISCORD_COMMUNITY_GUILD_ID"
	);
	process.exit(1);
}

console.log(
	`backfill-discord-bans: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-backfill-discord-bans",
	autoIndex: false,
});
try {
	const summary = await syncDiscordBans({ config, write });
	const counts = write ? summary.done : summary.planned;
	const parts = Object.entries(counts).map(([kind, n]) => `${kind} ${n}`);
	console.log(
		`backfill-discord-bans: compared ${summary.discordBans} Discord bans, ${summary.linked} linked accounts`
	);
	console.log(
		`backfill-discord-bans: ${write ? "done" : "would do"}: ${parts.join(", ")}${write ? `, failed ${summary.failed}` : ""}`
	);
} finally {
	await mongoose.disconnect();
}
