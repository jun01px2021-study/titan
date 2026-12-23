import { connection } from "next/server";
import { Suspense } from "react";

import { getLauncherRelease } from "@/lib/launcher/release";

import { LauncherPromoView } from "./launcher-promo-view";

interface LauncherPromoProps {
	className?: string;
}

/**
 * Reads the release feed; nothing while there is no valid release. The
 * reads are `no-store`, so they belong to a request: `connection()` first
 * hands a prerender (the build's static attempt) back to Next before any
 * fetch, so Next's "this route is dynamic" signal is never thrown inside
 * the loader, whose catch blocks would take it for a network failure.
 */
async function LauncherPromoFromFeed({ className }: LauncherPromoProps) {
	await connection();
	const release = await getLauncherRelease();
	if (!release) {
		return null;
	}
	return <LauncherPromoView className={className} release={release} />;
}

/**
 * The Titan Launcher banner for /downloads. It sits in its own Suspense
 * boundary, so the page never waits for the downloads host. Until the feed
 * answers the banner stands there without its button, at its full height, so
 * the page under it does not move. Without a valid release there is no banner.
 */
export function LauncherPromo(props: LauncherPromoProps) {
	return (
		<Suspense fallback={<LauncherPromoView {...props} release={null} />}>
			<LauncherPromoFromFeed {...props} />
		</Suspense>
	);
}
