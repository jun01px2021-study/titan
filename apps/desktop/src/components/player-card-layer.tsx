import { ProfileHoverCard } from "@hype/site/components/social/profile-hover";
import { QueryClientProvider } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";

import { useBackOnline } from "../lib/connection";
import { useEvent, useSettings } from "../lib/queries";
import { setSiteOrigin } from "../site/links";
import { siteQueries } from "../site/queries";

/**
 * The website's player card (#1834), mounted once for the whole launcher: a
 * player in the Feed and in the chat opens it on hover. It also keeps the
 * website's parts on the right site and account, whichever page is open.
 */
export function PlayerCardLayer() {
	const siteUrl = useSettings().data?.siteUrl;
	useEffect(() => {
		if (siteUrl) {
			setSiteOrigin(siteUrl);
		}
	}, [siteUrl]);
	// Signed in or out (here, in Account or on a site page): read it all again.
	const onAuthChanged = useCallback(() => {
		siteQueries.clear();
		siteQueries.invalidateQueries().catch(() => undefined);
	}, []);
	useEvent("auth://changed", onAuthChanged);
	const onBack = useCallback(() => {
		siteQueries.invalidateQueries().catch(() => undefined);
	}, []);
	useBackOnline(onBack);

	return (
		<QueryClientProvider client={siteQueries}>
			<ProfileHoverCard />
		</QueryClientProvider>
	);
}
