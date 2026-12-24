"use client";

import type {
	SteamGroupState,
	SteamGroupStatus,
} from "@hype/contracts/progression";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useIsSample } from "@/components/site/skullet";
import { api } from "@/lib/api-client";
import { EXTERNAL_LINKS } from "@/lib/external-links";

/** Under the ["progression", "dailies"] key, so a failed claim checks again. */
const QUERY_KEY = ["progression", "dailies", "steam-group"] as const;

const REASONS: Record<Exclude<SteamGroupState, "member">, string> = {
	"not-member": "You are not in the group yet.",
	private:
		"Your Steam groups are hidden. Set your Steam profile to public, then check again.",
	unavailable: "Steam is not answering right now. Try again in a minute.",
};

/** Why a task cannot be collected yet, and what the player can do about it. */
export interface TaskBlock {
	actions: ReactNode;
	text: string;
}

/**
 * Whether the viewer can collect the Steam group reward (#154). Asked apart
 * from the page's own data, so the page never waits for Steam, and only while
 * the reward is open. Coming back from Steam checks again.
 */
export function useSteamGroupTask(
	open: boolean,
	hint: string
): { blocked: TaskBlock | null; checking: boolean } {
	const sample = useIsSample();
	const { data, isError, isFetching, refetch } = useQuery({
		enabled: open && !sample,
		queryFn: () =>
			api.get<SteamGroupStatus>("/api/progression/dailies/steam-group"),
		queryKey: QUERY_KEY,
		refetchOnWindowFocus: (query) => query.state.data?.state !== "member",
		staleTime: 5000,
	});
	if (!open || data?.state === "member") {
		return { blocked: null, checking: false };
	}
	const state = isError ? "unavailable" : data?.state;
	if (!state) {
		return { blocked: null, checking: true };
	}
	const joining = state === "not-member";
	return {
		blocked: {
			actions: (
				<>
					{joining ? (
						<Button
							nativeButton={false}
							render={
								<a
									href={EXTERNAL_LINKS.steamGroup}
									rel="noopener noreferrer"
									target="_blank"
								/>
							}
							size="sm"
						>
							Join the group
						</Button>
					) : null}
					<Button
						busy={isFetching}
						onClick={() => refetch()}
						size="sm"
						variant="outline"
					>
						Check again
					</Button>
				</>
			),
			text: joining ? `${REASONS[state]} ${hint}` : REASONS[state],
		},
		checking: false,
	};
}
