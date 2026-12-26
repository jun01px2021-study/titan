// What a litter of two pets can give, before it is paid (#2017). The numbers
// come from GET /api/pets/breeding/odds, which reads the rules the roll uses.
import type { PetBreedingOddsResponse } from "@hype/contracts/pets/breeding-api";
import type { ReactNode } from "react";

import { formatChance } from "@/components/inventory/chest-contents";
import { qualityTextColor } from "@/lib/name-color";

function Chance({ children, pct }: { children: ReactNode; pct: number }) {
	return (
		<li className="flex items-center gap-2 px-3 py-1.5 text-sm">
			<span className="min-w-0 flex-1 break-words">{children}</span>
			<span className="shrink-0 text-muted-foreground text-xs tabular-nums">
				{formatChance(pct)}
			</span>
		</li>
	);
}

function Chances({ children, title }: { children: ReactNode; title: string }) {
	return (
		<div className="space-y-1.5">
			<h3 className="font-medium text-muted-foreground text-xs">{title}</h3>
			<ul className="rounded-lg bg-muted py-1">{children}</ul>
		</div>
	);
}

/** "Rex rests for 4 days after it." */
const restText = (name: string, days: number | null): string =>
	days === null
		? `It is the last litter of ${name}.`
		: `${name} rests for ${days} days after it.`;

export function BreedingOdds({
	names,
	odds,
}: {
	/** What the two parents are called, in the order they were asked. */
	names: readonly string[];
	odds: PetBreedingOddsResponse;
}) {
	return (
		<div className="space-y-3">
			<div className="grid gap-3 sm:grid-cols-2">
				<Chances title="Chance of each rarity">
					{odds.rarities.map(({ chancePct, rarity }) => (
						<Chance key={rarity} pct={chancePct}>
							<span style={{ color: qualityTextColor(rarity) }}>{rarity}</span>
						</Chance>
					))}
				</Chances>
				<Chances title="Also">
					{odds.species.map(({ chancePct, id, name }) => (
						<Chance key={id} pct={chancePct}>
							{name}
						</Chance>
					))}
					<Chance pct={odds.unusualPct}>
						<span className="text-[#8650AC] dark:text-[#C9A7E0]">Unusual</span>
					</Chance>
				</Chances>
			</div>
			<p className="max-w-prose text-muted-foreground text-xs">
				Every trait of the young comes from one of its parents, or in{" "}
				{formatChance(odds.mutationPct)} of the cases from neither. Its gender
				is a coin toss.{" "}
				{names
					.map((name, at) => restText(name, odds.restDays[at] ?? null))
					.join(" ")}
			</p>
		</div>
	);
}
