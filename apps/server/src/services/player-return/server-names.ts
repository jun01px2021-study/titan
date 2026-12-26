// The servers in the filter of /admin/retention. A server that moved keeps its
// name on the new machine, so two of one name also say on which days they had
// players.
import type { PlayerReturn } from "@hype/contracts/player-return";

export interface SeenServer {
	/** The first and the last day with a player, "YYYY-MM-DD"; null: none. */
	first: string | null;
	id: string;
	last: string | null;
	name: string;
}

const dayText = (day: string) =>
	new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
		day: "numeric",
		month: "short",
		timeZone: "UTC",
	});

/** "19 Dec to 23 Dec", or "19 Dec" for one day. */
function daysText({ first, last }: SeenServer): string {
	if (!(first && last)) {
		return "no players counted";
	}
	return first === last
		? dayText(first)
		: `${dayText(first)} to ${dayText(last)}`;
}

/** Adds `extra` to every name that more than one server has. */
function tellApart(
	servers: SeenServer[],
	extra: (server: SeenServer, place: number) => string
): SeenServer[] {
	const seen = new Map<string, number>();
	const names = servers.map(({ name }) => name);
	return servers.map((server) => {
		const place = (seen.get(server.name) ?? 0) + 1;
		seen.set(server.name, place);
		const shared = names.filter((name) => name === server.name).length > 1;
		return shared
			? { ...server, name: `${server.name} (${extra(server, place)})` }
			: server;
	});
}

/** The filter's servers by name, each name once. */
export function serverChoices(
	servers: readonly SeenServer[]
): PlayerReturn["options"]["servers"] {
	const oldestFirst = [...servers].sort(
		(a, b) =>
			(a.first ?? "").localeCompare(b.first ?? "") || a.id.localeCompare(b.id)
	);
	// Two of one name with the same days are numbered.
	return tellApart(tellApart(oldestFirst, daysText), (_, place) =>
		String(place)
	)
		.map(({ id, name }) => ({ id, name }))
		.sort((a, b) => a.name.localeCompare(b.name, "en"));
}
