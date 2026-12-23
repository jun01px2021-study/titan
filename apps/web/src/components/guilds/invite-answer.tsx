"use client";

import { Button } from "@hype/ui/components/button";

import { useMyGuild } from "@/hooks/use-my-guild";
import { api } from "@/lib/api-client";

import { useGuildAction } from "./use-guild-action";

/** The guild of an invite notification, from its link (/guilds/TAG). */
const GUILD_HREF_RE = /^\/guilds\/([A-Za-z0-9]{2,5})$/u;

interface InviteNotice {
	href: string | null;
	type: string;
}

function Answer({ onAnswered, tag }: { onAnswered: () => void; tag: string }) {
	const { data } = useMyGuild();
	const path = `/api/guilds/${encodeURIComponent(tag)}`;
	const accept = useGuildAction(() => api.post(`${path}/join`), {
		onDone: onAnswered,
		success: `Welcome to [${tag}].`,
	});
	const decline = useGuildAction(() => api.delete(`${path}/pending`), {
		onDone: onAnswered,
		success: "Invite declined.",
	});
	// Answered, withdrawn or lapsed: the row is plain history.
	if (!data?.invites.some((i) => i.guild.tag === tag)) {
		return null;
	}
	const busy = accept.isPending || decline.isPending;
	return (
		// Above the row's own full-size link.
		<div className="pointer-events-auto relative z-10 mt-2 flex w-fit gap-2">
			<Button busy={busy} onClick={() => accept.mutate()} size="sm">
				Accept
			</Button>
			<Button
				busy={busy}
				onClick={() => decline.mutate()}
				size="sm"
				variant="outline"
			>
				Decline
			</Button>
		</div>
	);
}

/**
 * Accept and Decline right on a guild invite's notification, while that
 * invite is still open. Nothing for any other notification.
 */
export function GuildInviteAnswer({
	notice,
	onAnswered,
}: {
	notice: InviteNotice;
	onAnswered: () => void;
}) {
	const tag =
		notice.type === "guild.invite"
			? GUILD_HREF_RE.exec(notice.href ?? "")?.[1]
			: undefined;
	return tag ? <Answer onAnswered={onAnswered} tag={tag} /> : null;
}
