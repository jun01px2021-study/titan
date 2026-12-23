"use client";

import type { SupplyOffer, SupplyPage } from "@hype/contracts/supply";

import type { DailySplit, DailyShelf as Picks } from "./daily-split";
import { OfferGrid } from "./offer-grid";
import { SectionTitle } from "./section-title";
import { TimeLeft } from "./time-left";

/** "New items in 5 h 12 min", on the server's clock. */
function NextRotation({
	nextAt,
	serverNow,
	onRotate,
}: {
	nextAt: string;
	serverNow: string;
	onRotate: () => void;
}) {
	return (
		<p className="text-sm">
			New items in{" "}
			<TimeLeft
				className="font-semibold"
				doneLabel="a moment"
				// A new rotation is a new countdown (it fires once).
				key={nextAt}
				onDone={onRotate}
				serverNow={serverNow}
				to={nextAt}
			/>
		</p>
	);
}

function DailyShelf({
	picks,
	page,
	onOrder,
	onExpire,
}: {
	picks: Picks;
	page: SupplyPage;
	onOrder: (offer: SupplyOffer) => void;
	onExpire: () => void;
}) {
	return (
		<section aria-labelledby="supply-daily-drop" className="space-y-4">
			<SectionTitle
				id="supply-daily-drop"
				lead="Rare items the shop never sells. A new set every day, while stock lasts."
				meta={
					page.rotation ? (
						<NextRotation
							nextAt={page.rotation.nextAt}
							onRotate={onExpire}
							serverNow={page.now}
						/>
					) : null
				}
				title="Daily drop"
			/>
			{picks.current.length > 0 ? (
				<OfferGrid
					offers={picks.current}
					onExpire={onExpire}
					onOrder={onOrder}
					priority
					serverNow={page.now}
				/>
			) : null}
			{picks.ended.length > 0 ? (
				<div className="space-y-2">
					<h3 className="font-semibold text-muted-foreground text-sm">Ended</h3>
					<OfferGrid
						compact
						offers={picks.ended}
						onExpire={onExpire}
						onOrder={onOrder}
						serverNow={page.now}
					/>
				</div>
			) : null}
		</section>
	);
}

/**
 * The shelf of the daily rotation, above the rest of the store: the daily
 * drop (rare items the shop never sells). Left out when it is off or has no
 * picks. When the countdown runs out, `onExpire` asks the server for the new
 * picks. The daily deals are on the shop's front page.
 */
export function DailyShelves({
	split,
	page,
	onOrder,
	onExpire,
}: {
	split: DailySplit;
	page: SupplyPage;
	onOrder: (offer: SupplyOffer) => void;
	onExpire: () => void;
}) {
	return split.drop ? (
		<DailyShelf
			onExpire={onExpire}
			onOrder={onOrder}
			page={page}
			picks={split.drop}
		/>
	) : null;
}
