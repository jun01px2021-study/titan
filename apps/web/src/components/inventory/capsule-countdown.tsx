"use client";

// The countdown of a Time Capsule (#935): a line in its window and a mark on its
// tile in the Chests view.
import { LockIcon } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { formatCountdown } from "../battlepass/pass-look";
import { opensInText } from "./capsule-time";

/** The countdown shows minutes, so twice a minute is enough. */
export const CAPSULE_TICK_MS = 30_000;

/** "Opens in 6d 4h" in the item's window. */
export function OpensIn({ opensAt }: { opensAt: string }) {
	const now = useNow(CAPSULE_TICK_MS);
	return <p className="text-sm tabular-nums">{opensInText(opensAt, now)}</p>;
}

/** The time left on a tile; nothing once it can be opened. */
export function CapsuleBadge({ opensAt }: { opensAt?: string | null }) {
	const now = useNow(CAPSULE_TICK_MS);
	const left = opensAt ? formatCountdown(opensAt, now) : null;
	if (!left) {
		return null;
	}
	return (
		<span className="absolute top-1 left-1 flex items-center gap-1 rounded bg-background/80 px-1 text-xs tabular-nums">
			<LockIcon aria-hidden className="size-3" />
			<span className="sr-only">Opens in </span>
			{left}
		</span>
	);
}
