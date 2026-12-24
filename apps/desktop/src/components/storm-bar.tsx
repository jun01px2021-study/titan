import {
	STORM_BANNER_ACTION,
	StormBanner,
} from "@hype/site/components/storms/storm-banner";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";

import { siteQueries } from "../site/queries";
import { StormJoin } from "./storm-join";

/**
 * The website's banner of a running Overcharge Storm (#1973), a bar on top of
 * the page (`ln-notice`, page.css). The banner reads with the website's
 * queries, the button in it with the launcher's.
 */
export function StormBar() {
	const launcher = useQueryClient();
	return (
		<QueryClientProvider client={siteQueries}>
			<StormBanner
				action={
					<QueryClientProvider client={launcher}>
						<StormJoin className={STORM_BANNER_ACTION} />
					</QueryClientProvider>
				}
				className="ln-notice shrink-0 px-8"
			/>
		</QueryClientProvider>
	);
}
