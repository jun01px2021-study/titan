import { cn } from "@hype/ui/lib/utils";

/**
 * SKULLET_BLOCK (site/skullet.tsx), written out: the server cannot read a
 * value of a browser file, and a loading screen should send no script for it.
 */
const BLOCK = { "skullet-block": "" } as const;

/**
 * A part of a leaderboard that Skullet draws as one solid block while the
 * board loads (a podium, a banner, a picture card). Give it the height the
 * part has on the page.
 */
export function LoadingBlock({ className }: { className: string }) {
	return <div className={cn("w-full", className)} {...BLOCK} />;
}
