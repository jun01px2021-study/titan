import { cn } from "cn";
import { useState } from "react";

import type { LiveCampaign } from "../lib/live-events";
import { atTitle, campaignTimes, LIVE_PATHS } from "../lib/live-events";
import { useLiveEvents } from "../lib/queries";
import { openSitePage } from "../lib/site-pages";
import { useTimeZone } from "../lib/time";
import { useNow } from "../lib/use-now";
import { Picture } from "./picture";

/**
 * The limited campaign on Home (#1684): its name with the time until it
 * opens and closes, from a week before it opens until it is over. The hover
 * gives the exact time in the player's zone. Outside that time there is no
 * card and no gap.
 */
export function HomeCampaign() {
	const campaign = useLiveEvents().data?.campaign;
	const now = useNow();
	const zone = useTimeZone();
	const times = campaign ? campaignTimes(campaign, now) : null;
	if (!(campaign && times)) {
		return null;
	}
	return (
		<section
			aria-label={`Limited campaign: ${campaign.name}`}
			className="flex flex-wrap items-center gap-3 rounded-3xl bg-card p-4"
			data-testid="home-campaign"
		>
			<CampaignPicture campaign={campaign} />
			<div className="min-w-0 flex-1">
				<h2 className="truncate font-display font-extrabold text-lg uppercase leading-none">
					{campaign.name}
				</h2>
				<p className="mt-2 flex flex-wrap gap-x-3 text-sm tabular-nums">
					{times.starts ? (
						<span
							className="font-semibold"
							title={atTitle("Starts", campaign.startsAt, zone, now)}
						>
							{times.starts}
						</span>
					) : null}
					<span
						className={cn(
							times.starts ? "text-muted-foreground" : "font-semibold"
						)}
						title={atTitle("Ends", campaign.endsAt, zone, now)}
					>
						{times.ends}
					</span>
				</p>
			</div>
			<button
				className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full bg-foreground/[0.08] px-4 font-semibold text-sm outline-none transition-colors hover:bg-foreground/[0.14] focus-visible:ring-2 focus-visible:ring-ring"
				onClick={() => openSitePage(LIVE_PATHS.campaign)}
				type="button"
			>
				See contracts
			</button>
		</section>
	);
}

/** Its picture; none when it has none or it does not load. */
function CampaignPicture({ campaign }: { campaign: LiveCampaign }) {
	const [broken, setBroken] = useState<string | null>(null);
	const { image } = campaign;
	if (!image || image === broken) {
		return null;
	}
	return (
		<Picture
			alt=""
			className="size-14 shrink-0 object-contain"
			onError={() => setBroken(image)}
			referrerPolicy="no-referrer"
			size={[56, 56]}
			src={image}
		/>
	);
}
