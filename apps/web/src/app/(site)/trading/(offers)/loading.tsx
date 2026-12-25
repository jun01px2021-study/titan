import { OfferCard } from "@/components/market/offer-card";
import { SAMPLE_OFFERS } from "@/components/market/samples";
import { ListSearch } from "@/components/site/list-search";
import { SampleSkeleton } from "@/components/site/skullet";

/**
 * Trade offers while they load, under the header and the tabs of the layout:
 * the real search and offer cards, drawn from sample offers as skeleton bones
 * (the sample never shows). In this folder and not above it: a new trade offer
 * would load all of it too (20 KB) and never show it.
 */
export default function TradingLoading() {
	return (
		<SampleSkeleton id="trading" label="Loading trade offers">
			<div className="space-y-4">
				<ListSearch
					className="max-w-xl"
					label="Search received trade offers"
					placeholder="Search by player name, SteamID or message"
				/>
				<div className="space-y-3">
					{SAMPLE_OFFERS.map((offer) => (
						<OfferCard key={offer.id} offer={offer} />
					))}
				</div>
			</div>
		</SampleSkeleton>
	);
}
