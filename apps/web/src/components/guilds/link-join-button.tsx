"use client";

import type { GuildLinkJoin } from "@hype/contracts/guild-social";
import { Button } from "@hype/ui/components/button";
import type { Route } from "next";
import { useRouter } from "next/navigation";

import { api } from "@/lib/api-client";

import { useGuildAction } from "./use-guild-action";

/** The Join button of an invite link; then on to the guild's page. */
export function LinkJoinButton({ code, tag }: { code: string; tag: string }) {
	const router = useRouter();
	const join = useGuildAction(
		() =>
			api.post<GuildLinkJoin>(
				`/api/guilds/invite-links/${encodeURIComponent(code)}/join`
			),
		{
			onDone: () => router.push(`/guilds/${encodeURIComponent(tag)}` as Route),
			success: `Welcome to [${tag}].`,
		}
	);
	return (
		<Button
			busy={join.isPending}
			disabled={join.isSuccess}
			onClick={() => join.mutate()}
			size="lg"
		>
			Join [{tag}]
		</Button>
	);
}
