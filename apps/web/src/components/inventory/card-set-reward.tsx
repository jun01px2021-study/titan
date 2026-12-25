import { cardCrate, crateSize } from "@hype/contracts/card-crate";

import { qualityColor } from "@/lib/items";

/** What crafting a set of `cards` cards gives, best rarity first (#2038). */
export function CardSetReward({ cards }: { cards: number }) {
	return (
		<div className="space-y-2">
			<p className="text-sm">
				<span className="font-semibold">Craft reward:</span> a Supply Crate with{" "}
				{crateSize(cards)} random items
			</p>
			<ul className="flex flex-wrap gap-2">
				{cardCrate(cards)
					.toReversed()
					.map(({ max, min, rarity, rewards }) => (
						<li
							className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-1.5 text-sm"
							key={rarity}
						>
							<span
								aria-hidden="true"
								className="size-2.5 shrink-0 rounded-full"
								style={{ background: qualityColor(rarity) }}
							/>
							<span className="font-medium">
								{rewards} {rarity}
							</span>
							{max > 1 ? (
								<span className="text-muted-foreground">
									{min} to {max} of each
								</span>
							) : null}
						</li>
					))}
			</ul>
		</div>
	);
}
