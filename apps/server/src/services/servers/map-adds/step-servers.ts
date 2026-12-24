// The new map on the game servers (titantf/titan#1489): each one is asked to
// download it with `sm_fetchmap <map>` (game/server/plugins/titan-mapfetch.sp).
// That only downloads: no server restarts and no map changes. The answer says
// "Fetching ..." at first, so a server is asked again on a later run until it
// says it has the map. One that is down gets it the first time it is played.
import type { MapAddServerState } from "@hype/contracts/staff-map-adds";
import { type MapAddRow, RconCommandModel } from "@hype/db";

import { queueRconCommand } from "../game";
import { getLivePings } from "../live";
import { MapAddRefused } from "./errors";
import {
	countOf,
	done,
	type MapAddStepRun,
	type StepResult,
	skipped,
} from "./step";

const JOB = "map-adds";
/** About half an hour with a run every two minutes. */
const MAX_TRIES = 15;
/** A server that was told to download is left alone this long. */
const ASK_AGAIN_MS = 90_000;
/** No answer to a command after this long: it is asked again. */
const NO_ANSWER_MS = 5 * 60_000;
const MESSAGE_MAX = 200;

const HAS_IT = /is already on the server/iu;
const GETS_IT = /\b(?:fetching|downloading)\b/iu;

type RowServer = MapAddRow["servers"][number];
interface Command {
	createdAt: Date;
	response: string | null;
}

const isOver = (state: MapAddServerState): boolean =>
	state === "done" || state === "offline" || state === "failed";

/** What a server's answer to `sm_fetchmap` means. */
export function readAnswer(
	response: string,
	tries: number
): Pick<RowServer, "message" | "state"> {
	if (HAS_IT.test(response)) {
		return {
			message:
				tries > 1
					? "It has the map."
					: "It has a map with this name already and keeps that file.",
			state: "done",
		};
	}
	if (GETS_IT.test(response)) {
		return { message: "It is downloading the map.", state: "waiting" };
	}
	const said = response.trim().slice(0, MESSAGE_MAX);
	return {
		message: said
			? `It did not start the download. It said: ${said}`
			: "It did not start the download: it gave an empty answer.",
		state: "failed",
	};
}

/** The next state of one server; `ask` sends the command. */
async function follow(
	server: RowServer,
	{
		ask,
		command,
		now,
		online,
	}: {
		ask: () => Promise<RowServer["commandId"]>;
		command: Command | undefined;
		now: number;
		online: boolean;
	}
): Promise<RowServer> {
	if (!online) {
		return {
			...server,
			message: "It is offline. It gets the map the first time it is played.",
			state: "offline",
		};
	}
	const asked = command ? now - command.createdAt.getTime() : 0;
	if (command && command.response === null && asked < NO_ANSWER_MS) {
		return { ...server, message: "It was asked.", state: "waiting" };
	}
	const answer =
		command && command.response !== null
			? readAnswer(command.response, server.tries)
			: null;
	if (answer && (answer.state !== "waiting" || asked < ASK_AGAIN_MS)) {
		return { ...server, ...answer };
	}
	if (server.tries >= MAX_TRIES) {
		return {
			...server,
			message: answer
				? "It still does not have the map. Its disk may be full."
				: "It does not answer.",
			state: "failed",
		};
	}
	return {
		commandId: await ask(),
		message: answer?.message ?? "It was asked.",
		serverId: server.serverId,
		state: "waiting",
		tries: server.tries + 1,
	};
}

function resultOf(servers: readonly RowServer[]): StepResult {
	const count = (state: MapAddServerState) =>
		servers.filter((server) => server.state === state).length;
	const text = [
		`On ${count("done")} of ${countOf(servers.length, "server")}`,
		count("waiting") > 0 ? `${count("waiting")} on the way` : "",
		count("offline") > 0 ? `${count("offline")} offline` : "",
		count("failed") > 0 ? `${count("failed")} failed` : "",
	]
		.filter(Boolean)
		.join(", ");
	if (count("waiting") > 0) {
		return { message: `${text}.`, state: "waiting" };
	}
	if (count("failed") > 0) {
		// Asked often enough: staff look at the server, then press Retry.
		throw new MapAddRefused(`${text}.`);
	}
	return done(`${text}.`);
}

export const serversStep: MapAddStepRun = async (run) => {
	const { map, servers } = run.row;
	if (servers.length === 0) {
		return skipped("No server was picked.");
	}
	const open = servers.filter((server) => !isOver(server.state));
	const [pings, commands] = await Promise.all([
		getLivePings(
			Date.now(),
			open.map((server) => server.serverId)
		),
		RconCommandModel.find({
			_id: { $in: open.flatMap((server) => server.commandId ?? []) },
		})
			.select("createdAt response")
			.lean(),
	]);
	const online = new Set(pings.map((ping) => String(ping.serverId)));
	const commandOf = new Map(
		commands.map((command): [string, Command] => [
			String(command._id),
			{ createdAt: command.createdAt, response: command.response ?? null },
		])
	);
	const next: RowServer[] = [];
	for (const server of servers) {
		if (isOver(server.state)) {
			next.push(server);
			continue;
		}
		next.push(
			// biome-ignore lint/performance/noAwaitInLoops: saved in one go right after
			await follow(server, {
				ask: async () => {
					const doc = await queueRconCommand({
						command: `sm_fetchmap ${map}`,
						issuerJob: JOB,
						serverId: server.serverId,
					});
					return doc._id;
				},
				command: commandOf.get(String(server.commandId)),
				now: Date.now(),
				online: online.has(String(server.serverId)),
			})
		);
	}
	await run.save({ servers: next });
	return resultOf(next);
};
