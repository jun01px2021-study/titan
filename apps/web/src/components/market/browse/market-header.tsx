"use client";

import type { MarketPulse } from "@hype/contracts/market-browse";
import { BROWSE_SEARCH_MAX } from "@hype/contracts/market-browse-limits";
import { Button } from "@hype/ui/components/button";
import { Card } from "@hype/ui/components/card";
import { PlusIcon, TagIcon } from "lucide-react";
import { Num } from "@/components/core/num";
import { ListSearchBox } from "@/components/items/picker/list-bar";
import { PageHeader } from "@/components/site/page-header";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";

function Fact({ value, label }: { value: number; label: string }) {
	return (
		<Card className="min-w-36 flex-1 flex-col-reverse gap-1 px-4" size="sm">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="font-display font-extrabold text-3xl tabular-nums leading-none">
				<Num value={value} />
			</dd>
		</Card>
	);
}

/**
 * What matters on the market right now, as numbers from the live routes: the
 * list's own `pulse` and the Supply Store's limited offers. A number whose
 * route did not answer is left out, never made up.
 */
function Facts({
	facts,
	limited,
}: {
	facts: MarketPulse["facts"] | null;
	limited: number | null;
}) {
	if (!facts && limited === null) {
		return null;
	}
	return (
		<dl className="flex flex-wrap gap-2">
			{facts ? (
				<>
					<Fact
						label={facts.forSale === 1 ? "item for sale" : "items for sale"}
						value={facts.forSale}
					/>
					<Fact label="sold in the last 24 hours" value={facts.sold24h} />
					<Fact
						label={
							facts.openOrders === 1 ? "open buy order" : "open buy orders"
						}
						value={facts.openOrders}
					/>
				</>
			) : null}
			{limited === null ? null : (
				<Fact
					label={limited === 1 ? "limited offer live" : "limited offers live"}
					value={limited}
				/>
			)}
		</dl>
	);
}

/**
 * Top of the market page, under its sections (market-tabs.tsx): the page
 * title and, from a tablet up, the two things a player can start here (on a
 * phone those live in the bar that stays on screen, market-browser.tsx),
 * then the search and the live facts as a row of cards.
 */
export function MarketHeader({
	q,
	onSearch,
	facts,
	limited,
	signedIn,
	onSell,
	onCreateBox,
}: {
	q: string;
	onSearch: (q: string) => void;
	facts: MarketPulse["facts"] | null;
	/** Limited offers on sale in the Supply Store; null: not known. */
	limited: number | null;
	signedIn: boolean;
	onSell: () => void;
	onCreateBox: () => void;
}) {
	return (
		<div className="space-y-4">
			<PageHeader
				actions={
					<div className="hidden items-center gap-2 md:flex">
						{signedIn ? (
							<>
								<Button onClick={onCreateBox} variant="outline">
									<PlusIcon data-icon="inline-start" />
									Create a mystery box
								</Button>
								<Button onClick={onSell}>
									<TagIcon data-icon="inline-start" />
									Sell an item
								</Button>
							</>
						) : (
							<SteamSignInButton
								label="Sign in to buy and sell"
								size="default"
							/>
						)}
					</div>
				}
				className="pb-0"
				description="Buy from other players, sell what you do not use, or trade item for item."
				title="Market"
			/>
			<search className="flex">
				<ListSearchBox
					label="Search the Market"
					max={BROWSE_SEARCH_MAX}
					onChange={onSearch}
					placeholder="Search by item name or quality"
					remote
					value={q}
				/>
			</search>
			<Facts facts={facts} limited={limited} />
		</div>
	);
}
