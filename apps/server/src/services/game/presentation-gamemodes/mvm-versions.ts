// The versions an MvM run was played on (#1845): its weapon lists, the game
// server's Titan version and the mission file. Older plugins send none, and
// their rows have none: the pages say "Version unknown".
import type { mvmMissionComplete } from "@hype/game-contract";
import type { z } from "zod";

type Payload = z.infer<(typeof mvmMissionComplete)["payload"]>;
type Versions = NonNullable<Payload["versions"]>;

/** "x1000:2", as the rows keep a list and its version. */
export const listVersion = ({
	list,
	version,
}: Versions["lists"][number]): string => `${list}:${version}`;

const listVersions = (versions: Versions) => [
	...new Set(versions.lists.map(listVersion)),
];

/** Whether a list was in use in two versions: it changed in the middle. */
const isMixed = (versions: Versions): boolean =>
	listVersions(versions).length >
	new Set(versions.lists.map(({ list }) => list)).size;

/** A run on two versions of a list counts for neither, so it has no rank. */
export function withVersions<T extends Pick<Payload, "unranked" | "versions">>(
	payload: T
): T {
	return payload.unranked === "" &&
		payload.versions &&
		isMixed(payload.versions)
		? { ...payload, unranked: "settings" }
		: payload;
}

/** The fields a row has about its versions; none when nobody sent them. */
export const versionFields = ({ versions }: Pick<Payload, "versions">) =>
	versions && {
		listVersions: listVersions(versions),
		missionHash: versions.mission,
		serverVersion: versions.server,
	};
