// "Interested" (#1922): what a target is right now, from the same live state
// the server list, the queue and "Challenge now" read.
import {
	INTERESTED_JOIN_PARAM,
	type InterestedTarget,
	interestedKey,
} from "@hype/contracts/interested";
import {
	MACHINE_ATTACKS,
	playlistKey,
	playlistOwnName,
} from "@hype/contracts/playlists";

import { cached } from "../../stats/cache";
import { missionNamed } from "../../stats/mission-records";
import { type ChallengeServer, canRun, isOn } from "../challenge-now/rules";
import { loadWorld } from "../challenge-now/world";
import { getServerViews, type ServerView } from "../live";
import { loadQueueServers } from "../queue/world";

/** A list of players asks about the same servers: they are read this often. */
const TTL_MS = 5000;

export type JoinServer = Pick<
	ChallengeServer,
	"connectUrl" | "free" | "id" | "name" | "playing"
>;

export interface Place {
	/** Its page on the website, with the target to join. */
	href: string;
	/** Where it is on now: for a mission the servers that run it already. */
	servers: readonly JoinServer[];
	title: string;
}

/** The playlist of a server on the website (web: playlist-model.ts). */
export function playlistOf({
	state,
	tags,
}: Pick<ServerView, "tags"> & {
	state: Pick<NonNullable<ServerView["state"]>, "hostname" | "mission"> | null;
}): string {
	const own = tags.map((tag) => tag.toLowerCase());
	const mission = (state?.mission ?? "").toLowerCase();
	const attacks =
		own.includes("machineattacks") ||
		(!own.includes("mvm") && mission.includes("machineattacks"));
	return attacks ? MACHINE_ATTACKS : playlistOwnName(state?.hostname ?? "");
}

const openServers = (now: Date) =>
	cached("servers:interested:open", TTL_MS, async () => {
		const [servers, { views }] = await Promise.all([
			loadQueueServers(now),
			getServerViews(now.getTime(), false),
		]);
		return { servers, views };
	});

const hrefOf = (page: string, target: InterestedTarget) =>
	`${page}?${INTERESTED_JOIN_PARAM}=${encodeURIComponent(interestedKey(target))}`;

/** What a target is now, or null when none of our servers has or can run it. */
export async function findPlace(
	target: InterestedTarget,
	now: Date
): Promise<Place | null> {
	if (target.kind === "mission") {
		const { map, mission } = target;
		const world = await cached("servers:interested:world", TTL_MS, () =>
			loadWorld(now)
		);
		if (!canRun(world, target)) {
			return null;
		}
		const { id, name } = await missionNamed({ map, popfile: mission });
		return {
			href: hrefOf(`/leaderboards/missions/${encodeURIComponent(id)}`, target),
			servers: [...world.values()].filter((server) =>
				isOn(server, map, mission)
			),
			title: name,
		};
	}
	const { servers, views } = await openServers(now);
	if (target.kind === "server") {
		const server = servers.get(target.serverId);
		return server
			? {
					href: hrefOf(`/servers/${server.id}`, target),
					servers: [server],
					title: server.name,
				}
			: null;
	}
	const names = views
		.filter((view) => servers.has(view.serverId))
		.map((view) => ({ id: view.serverId, name: playlistOf(view) }))
		.filter(({ name }) => playlistKey(name) === target.playlist);
	const [first] = names;
	return first
		? {
				href: hrefOf("/servers", target),
				servers: names.flatMap(({ id }) => servers.get(id) ?? []),
				title: first.name,
			}
		: null;
}

/** Whether the player is on one of the place's servers right now. */
export const isPlaying = (place: Place, steamId: string): boolean =>
	place.servers.some((server) => server.playing.has(steamId));
