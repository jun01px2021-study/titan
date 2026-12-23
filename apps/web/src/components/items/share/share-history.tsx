"use client";

import type { ItemHistory } from "@hype/contracts/item-history";

import { useMe } from "@/hooks/use-me";

import { ShareToFeedButton } from "./share-to-feed";
import { mayShareCopy } from "./shared-item";

/** "Share to feed" on one copy's page, for whoever may share that copy. */
export function ShareHistoryButton({ history }: { history: ItemHistory }) {
	const { data: me } = useMe();
	return mayShareCopy(history, me?.user.steamId) ? (
		<ShareToFeedButton
			name={history.item.name}
			target={{ place: "copy", ref: String(history.serial) }}
		/>
	) : null;
}
