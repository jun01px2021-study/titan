"use client";

import { plainText, shownName } from "@hype/contracts/colour-codes";
import { SHINY_LABEL } from "@hype/contracts/shiny";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { ItemTile } from "@/components/items/item-tile";
import type { Listing } from "@/components/market/types";
import { MARKET_KEY } from "@/components/market/use-market-action";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { api } from "@/lib/api-client";
import { countLabel } from "@/lib/format";

import { BlockBody } from "./block-state";
import type { TradeOptions } from "./types";

type Want = TradeOptions["wants"][number];

/** The copies given for one want: the viewer's pick, else the default. */
const givenFor = (want: Want, picks: Record<string, string[]>) =>
	picks[want.item.id] ?? want.picked;

/** The viewer's copies of one wanted item as toggles: pick exactly `quantity`. */
function CopyPicker({
	want,
	given,
	onChange,
}: {
	want: Want;
	given: string[];
	onChange: (ids: string[]) => void;
}) {
	const toggle = (id: string) => {
		if (given.includes(id)) {
			onChange(given.filter((g) => g !== id));
		} else if (given.length < want.quantity) {
			onChange([...given, id]);
		} else {
			// Full: the new pick replaces the oldest one.
			onChange([...given.slice(1), id]);
		}
	};
	return (
		<ul className="flex flex-wrap gap-2">
			{want.copies.map((copy, index) => {
				const on = given.includes(copy.inventoryItemId);
				const note = [
					copy.equipped ? "equipped" : null,
					copy.favourite ? "favourite" : null,
					copy.shiny ? SHINY_LABEL : null,
					copy.unusual ? "Unusual" : null,
				]
					.filter(Boolean)
					.join(", ");
				return (
					<li key={copy.inventoryItemId}>
						<button
							aria-label={`Copy ${index + 1}${note ? `, ${note}` : ""}`}
							aria-pressed={on}
							className={cn(
								"flex flex-col items-center gap-0.5 rounded-lg p-1 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
								on ? "bg-brand/20" : "bg-tint hover:bg-tint-strong"
							)}
							onClick={() => toggle(copy.inventoryItemId)}
							type="button"
						>
							<ItemTile
								copyId={copy.inventoryItemId}
								item={{ ...want.item, ...copy }}
								size={40}
								tooltip={false}
							/>
							<span className={on ? "font-semibold" : "text-muted-foreground"}>
								{on ? "Giving" : note || "Keep"}
							</span>
						</button>
					</li>
				);
			})}
		</ul>
	);
}

/**
 * "Trade for it": lists exactly what leaves the viewer's inventory and what
 * arrives before they confirm. Every copy they own of a wanted item is shown
 * with its own details, and they choose which ones go; the default never takes
 * an equipped, favourited, Unusual or Shiny copy.
 */
export function TradeForItDialog({
	listing,
	onOpenChange,
	pending,
	onConfirm,
}: {
	/** The listing to trade for; null closes the dialog. */
	listing: Listing | null;
	onOpenChange: (open: boolean) => void;
	pending: boolean;
	onConfirm: (listing: Listing, give: string[]) => void;
}) {
	const [picks, setPicks] = useState<Record<string, string[]>>({});
	const options = useQuery({
		enabled: Boolean(listing),
		queryFn: () =>
			api.get<TradeOptions>(`/api/market/listings/${listing?.id}/trade`),
		queryKey: [...MARKET_KEY, "trade-options", listing?.id],
		staleTime: 0,
	});
	const name = listing?.item
		? `${listing.item.quality} ${plainText(listing.item.name)}`
		: "this item";

	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					setPicks({});
				}
				onOpenChange(open);
			}}
			open={Boolean(listing)}
		>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Trade for {name}?</DialogTitle>
					<DialogDescription>
						A listing is instant and at a fixed price: the items below leave
						your inventory, and the {name} is yours at once. This cannot be
						undone.
					</DialogDescription>
				</DialogHeader>
				<BlockBody
					block={{
						data: listing ? options.data : undefined,
						error: options.error,
						retry: () => {
							options.refetch();
						},
					}}
					what="what this trade takes"
				>
					{(data) => {
						const give = data.wants.flatMap((w) => givenFor(w, picks));
						const complete = data.wants.every(
							(w) => givenFor(w, picks).length === w.quantity
						);
						return (
							<div className="space-y-3">
								<section className="space-y-2 rounded-xl bg-muted px-3 py-2.5">
									<h3 className="font-semibold text-sm">You give</h3>
									{data.wants.map((want) => {
										const given = givenFor(want, picks);
										return (
											<div className="space-y-1.5" key={want.item.id}>
												<p className="text-sm">
													{countLabel(want.quantity, "copy", "copies")} of{" "}
													<span className="font-medium">
														{want.item.quality}{" "}
														<ColouredText text={shownName(want.item)} />
													</span>
													<span className="text-muted-foreground">
														{" "}
														(you have {want.copies.length})
													</span>
												</p>
												{want.copies.length > 0 ? (
													<CopyPicker
														given={given}
														onChange={(ids) =>
															setPicks({ ...picks, [want.item.id]: ids })
														}
														want={want}
													/>
												) : null}
												{given.length < want.quantity ? (
													<p className="text-destructive text-xs" role="alert">
														{want.copies.length < want.quantity
															? `You need ${want.quantity - want.copies.length} more.`
															: `Pick ${want.quantity - given.length} more. Equipped, favourited, Unusual and Shiny copies are only given when you pick them.`}
													</p>
												) : null}
											</div>
										);
									})}
									{data.credits > 0 ? (
										<p className="text-sm">
											<CurrencyAmount
												amount={data.credits}
												className="font-semibold"
												currency="credits"
											/>{" "}
											from your balance
										</p>
									) : null}
								</section>
								<section className="flex items-center gap-3 rounded-xl bg-brand/15 px-3 py-2.5">
									<ItemTile item={listing?.item ?? null} size={48} />
									<div className="min-w-0 text-sm">
										<h3 className="font-semibold">You get</h3>
										<p className="truncate">
											{name} from {listing?.seller.name}
										</p>
									</div>
								</section>
								<DialogFooter>
									<Button
										busy={pending}
										disabled={!(complete && data.canFulfil)}
										onClick={() => {
											if (listing) {
												onConfirm(listing, give);
											}
										}}
									>
										{pending ? "Trading…" : "Trade for it"}
									</Button>
								</DialogFooter>
							</div>
						);
					}}
				</BlockBody>
			</DialogContent>
		</Dialog>
	);
}
