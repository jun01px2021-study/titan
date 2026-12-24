// "Interested" on a quiet server of Home's list (#1922): which rows have the
// button, what it says, and the counts, kept with the list. titan.tf sends
// everybody a notice once enough players are interested
// (src-tauri/src/interested.rs, packages/contracts/src/interested.ts).
import { seedingTarget } from "@hype/contracts/servers-limits";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { pollEvery, useActivity } from "./activity";
import { useCurrentGame } from "./current-game";
import { isJoinable } from "./home";
import { keys } from "./keys";
import { useAccount, useCommand } from "./queries";
import { playedServer } from "./servers";
import { call } from "./tauri";
import type { Server } from "./types";

export interface ServerInterest {
	/** Everybody who is interested now. */
	count: number;
	/** The signed-in player is one of them. */
	mine: boolean;
	serverId: string;
}

export interface InterestedCommands {
	/** Servers that can't be played now are left out. */
	server_interest: { args: { serverIds: string[] }; result: ServerInterest[] };
	set_server_interest: {
		args: { on: boolean; serverId: string };
		result: ServerInterest;
	};
}

/**
 * Players it takes until the notice goes out: `INTERESTED_NEEDED` of
 * @hype/contracts/interested, which would bring its schemas along.
 */
export const NEEDED = seedingTarget("");

/**
 * The servers of `shown` worth waiting for: empty or nearly empty (fewer
 * players than the map needs to get going), open to everybody, and not the
 * one being played on.
 */
export function quietServers(
	shown: readonly Server[],
	playingOn: string | null | undefined
): Server[] {
	const mine = playedServer(shown, playingOn ?? "");
	return shown.filter(
		(server) =>
			server !== mine &&
			isJoinable(server) &&
			(server.state?.players ?? 0) < seedingTarget(server.state?.map ?? "")
	);
}

/** "Interested 2/5"; the number alone once there are more than it takes. */
export const interestText = (count: number) =>
	`Interested ${count > NEEDED ? count : `${count}/${NEEDED}`}`;

/** What to expect after pressing it. */
export const joinedText = (count: number) =>
	count >= NEEDED
		? "Enough players for a game. Press Connect to join them."
		: `You get a notice at ${NEEDED} players. Ends in an hour, or when you join or leave a server.`;

/** `list` with the new answer of one server. */
export const withInterest = (
	list: readonly ServerInterest[] | undefined,
	next: ServerInterest
) => list?.map((old) => (old.serverId === next.serverId ? next : old));

const REFRESH_MS = 30_000;
const QUIET_REFRESH_MS = 5 * 60_000;

/**
 * Who is interested in the quiet servers among `shown`, by server id. One
 * question for all of them, every 30 s like the list's own poll: the live
 * stream has no hint for it.
 */
export function useServerInterest(
	shown: readonly Server[]
): ReadonlyMap<string, ServerInterest> {
	const account = useAccount();
	const game = useCurrentGame();
	const playingOn = game ? game.address : account.data?.playing?.address;
	const serverIds = quietServers(shown, playingOn)
		.map((server) => server.serverId)
		.sort();
	const user = account.data?.user.id ?? "";
	const { data } = useQuery({
		enabled: serverIds.length > 0 && !account.isPending,
		// The list's order changed: keep the counts of this account meanwhile.
		placeholderData: (before: ServerInterest[] | undefined, query) =>
			query?.queryKey[1] === user ? before : undefined,
		queryFn: () => call("server_interest", { serverIds }),
		queryKey: [...keys.interested, user, serverIds],
		refetchInterval: pollEvery(useActivity(), REFRESH_MS, QUIET_REFRESH_MS),
		retry: false,
	});
	return new Map(
		data
			?.filter((interest) => serverIds.includes(interest.serverId))
			.map((interest) => [interest.serverId, interest] as const)
	);
}

/**
 * Presses the button. Signed out it starts the sign-in, as on a titan.tf page
 * inside the launcher.
 */
export function useInterestToggle() {
	const client = useQueryClient();
	const account = useAccount();
	const signIn = useCommand("start_sign_in");
	const save = useCommand("set_server_interest", [], {
		success: (answer) => {
			// A count asked for before the press would undo it.
			client
				.cancelQueries({ queryKey: keys.interested })
				.then(() =>
					client.setQueriesData<ServerInterest[]>(
						{ queryKey: keys.interested },
						(list) => withInterest(list, answer)
					)
				)
				.catch(() => undefined);
			return answer.mine ? joinedText(answer.count) : null;
		},
	});
	const toggle = ({ mine, serverId }: ServerInterest) => {
		if (account.data === null) {
			signIn.mutate(undefined, {
				onSuccess: () => toast.info("Continue signing in in your browser"),
			});
			return;
		}
		save.mutate({ on: !mine, serverId });
	};
	return { pending: save.isPending || signIn.isPending, toggle };
}
