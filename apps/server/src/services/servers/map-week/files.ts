// Which servers have the map's file (titantf/titan#377). A server is asked with
// the game's own `maps <name>` command: it lists the files it has and changes
// nothing. The answer comes with a later run of the job. No server downloads
// anything here: one without the file is left out.
import {
	type MapWeekCheckRow,
	MapWeekModel,
	type MapWeekRow,
	type mongoose,
	RconCommandModel,
} from "@hype/db";

import { queueRconCommand } from "../game";
import { getLivePings } from "../live";
import { isStockMap } from "../map-adds/stock-maps";

type Id = mongoose.Types.ObjectId;

const JOB = "map-week";
/** No answer after this long: the server is asked again. */
const NO_ANSWER_MS = 5 * 60_000;
/** A server without the file may have got it since. */
const ASK_AGAIN_MS = 60 * 60_000;

const WORDS = /[\s/\\]+/u;

/** What is known about a server and the file. */
export type FileState = "has" | "missing" | "offline" | "waiting";

/** Whether an answer to `maps <map>` lists exactly this map. */
export function listsMap(answer: string, map: string): boolean {
	const file = `${map}.bsp`.toLowerCase();
	return answer.toLowerCase().split(WORDS).includes(file);
}

const stateOf = ({ has }: MapWeekCheckRow): FileState => {
	if (has === null) {
		return "waiting";
	}
	return has ? "has" : "missing";
};

/** The check with the server's answer in it, when that came. */
function withAnswer(
	check: MapWeekCheckRow,
	answer: string | null | undefined,
	map: string
): MapWeekCheckRow {
	return check.has === null && typeof answer === "string"
		? { ...check, has: listsMap(answer, map) }
		: check;
}

function isDue(check: MapWeekCheckRow | undefined, now: number): boolean {
	if (!check) {
		return true;
	}
	const age = now - check.askedAt.getTime();
	return check.has === null ? age >= NO_ANSWER_MS : age >= ASK_AGAIN_MS;
}

/** Reads the answers, asks the servers that are due, and says where it stands. */
export async function serversWithMap(
	week: MapWeekRow,
	serverIds: readonly Id[],
	now: Date
): Promise<Map<string, FileState>> {
	if (isStockMap(week.map.toLowerCase())) {
		return new Map<string, FileState>(
			serverIds.map((id) => [String(id), "has"])
		);
	}
	const checks = new Map(
		week.checks.map((check) => [String(check.serverId), check])
	);
	const open = serverIds.filter((id) => checks.get(String(id))?.has !== true);
	const [pings, commands] = await Promise.all([
		getLivePings(now.getTime(), [...open]),
		RconCommandModel.find({
			_id: {
				$in: open.flatMap((id) => checks.get(String(id))?.commandId ?? []),
			},
		})
			.select("response")
			.lean(),
	]);
	const online = new Set(pings.map((ping) => String(ping.serverId)));
	const answers = new Map(
		commands.map((command) => [String(command._id), command.response])
	);
	const states = new Map<string, FileState>(
		serverIds.map((id) => [String(id), "has"])
	);
	for (const serverId of open) {
		const key = String(serverId);
		const asked = checks.get(key);
		let check = asked
			? withAnswer(asked, answers.get(String(asked.commandId)), week.map)
			: undefined;
		if (check?.has !== true && isDue(check, now.getTime())) {
			if (!online.has(key)) {
				states.set(key, "offline");
				continue;
			}
			// biome-ignore lint/performance/noAwaitInLoops: a few servers, once an hour at most
			const { _id } = await queueRconCommand({
				command: `maps ${week.map}`,
				issuerJob: JOB,
				serverId,
			});
			check = { askedAt: now, commandId: _id, has: null, serverId };
		}
		if (check) {
			checks.set(key, check);
			states.set(key, stateOf(check));
		}
	}
	if (open.length > 0) {
		// Only while it is still this map: staff may have picked another one.
		await MapWeekModel.updateOne(
			{ _id: week._id, map: week.map },
			{ $set: { checks: [...checks.values()] } }
		);
	}
	return states;
}
