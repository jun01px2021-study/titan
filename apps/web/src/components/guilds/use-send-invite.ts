"use client";

import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { useGuildAction } from "./use-guild-action";

/**
 * Invite one player to the guild. A player who already asked to join is let
 * in right away, so the toast says which of the two happened. The API's own
 * message shows when it is not allowed (limits, pause after a decline).
 */
export function useSendInvite(tag: string) {
	return useGuildAction(
		async ({ name, steamId }: { name?: string; steamId: string }) => {
			const { status } = await api.post<{ status: "invited" | "joined" }>(
				`/api/guilds/${encodeURIComponent(tag)}/invites`,
				{ steamId }
			);
			const who = name ?? "This player";
			toast.success(
				status === "joined"
					? `${who} had asked to join and is now in [${tag}].`
					: `Invite to [${tag}] sent${name ? ` to ${name}` : ""}.`
			);
		},
		{ running: "Sending the invite" }
	);
}
