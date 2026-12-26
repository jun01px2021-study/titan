"use client";

import { cn } from "@hype/ui/lib/utils";

import { SKULLET_BLOCK } from "@/components/site/skullet";

/**
 * A part of a leaderboard that Skullet draws as one solid block while the
 * board loads (a podium, a banner, a picture card). Give it the height the
 * part has on the page.
 */
export function LoadingBlock({ className }: { className: string }) {
	return <div className={cn("w-full", className)} {...SKULLET_BLOCK} />;
}
