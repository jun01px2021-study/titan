"use client";

import type { ThreadUnread } from "@hype/contracts/forum";
import { Button } from "@hype/ui/components/button";
import { ArrowDownToLineIcon } from "lucide-react";
import { TAP_AREA } from "@/lib/tap-area";
import { newRepliesText } from "./unread";

/** At the top of a thread opened before: down to the first new reply (#1231). */
export function UnreadJump({
	busy,
	onJump,
	unread,
}: {
	/** Its page of replies is loading. */
	busy: boolean;
	onJump: (reply: { id: string }) => void;
	unread: ThreadUnread;
}) {
	return (
		<Button
			busy={busy}
			className={TAP_AREA}
			onClick={() => onJump({ id: unread.firstId })}
			size="sm"
			type="button"
			variant="secondary"
		>
			<ArrowDownToLineIcon data-icon="inline-start" />
			{newRepliesText(unread.count)}, jump to the first
		</Button>
	);
}
