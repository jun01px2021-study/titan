// "Owls finished its guild contracts" in the main activity feed (#1739): one
// post for a guild whose week ended with a gold medal, written in the
// transaction that closes the week, so there is one per guild and week. A week
// closed long after its end (nobody looked) is no news.
import { WEEK_MS } from "@hype/contracts/guilds-week";
import { GuildModel } from "@hype/db";

import { createSystemPost } from "../social/system-posts";
import type { Bar, WeekLean } from "./contract-bars";
import type { Session } from "./guards";

/** A week that ended longer ago than this is no news. */
const NEWS_MS = 2 * 24 * 60 * 60 * 1000;

export async function shareGuildContracts(
	week: WeekLean,
	bars: ReadonlyMap<string, Bar>,
	nowMs: number,
	session: Session
): Promise<void> {
	const medals = [...bars.values()].map(({ medal }) => medal);
	const gold = medals.filter((medal) => medal === "gold").length;
	const silver = medals.filter((medal) => medal === "silver").length;
	const endedMs = nowMs - week.weekStart.getTime() - WEEK_MS;
	if (gold === 0 || endedMs > NEWS_MS) {
		return;
	}
	const guild = await GuildModel.findById(week.guildId)
		.select("name tag")
		.session(session)
		.lean<{ name: string; tag: string } | null>();
	if (guild) {
		await createSystemPost(
			"guild_contract",
			{ gold, name: guild.name, silver, tag: guild.tag },
			{ refId: String(week.guildId), refType: "Guild", session }
		);
	}
}
