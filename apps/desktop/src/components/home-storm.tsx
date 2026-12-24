import {
	NextStorm,
	STORM_ACTION,
} from "@hype/site/components/storms/next-storm";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";

import { useTimeZone } from "../lib/time";
import { siteQueries } from "../site/queries";
import { StormJoin } from "./storm-join";

/**
 * The website's card of the next Overcharge Storm on Home (#1973), in the
 * launcher's time zone. The card reads with the website's queries, the button
 * in it with the launcher's.
 */
export function HomeStorm() {
	const launcher = useQueryClient();
	const zone = useTimeZone();
	return (
		<QueryClientProvider client={siteQueries}>
			<NextStorm
				action={
					<QueryClientProvider client={launcher}>
						<StormJoin className={STORM_ACTION} />
					</QueryClientProvider>
				}
				zone={zone}
			/>
		</QueryClientProvider>
	);
}
