"use client";

// What an egg can give, before it is hatched (#1608). The numbers come from
// GET /api/pets/odds, which reads them from the same table the hatch rolls on.
import type { PetOddsResponse } from "@hype/contracts/pets/api";
import { PET_FEMALE_PCT } from "@hype/contracts/pets/gender";
import { PET_PERK_NAMES } from "@hype/contracts/pets/words";

import { formatChance } from "@/components/inventory/chest-contents";
import { qualityTextColor } from "@/lib/name-color";

function Rarity({ rarity }: { rarity: PetOddsResponse["rarities"][number] }) {
	return (
		<li className="flex items-center gap-2 px-3 py-1.5 text-sm">
			<span className="min-w-0 flex-1">
				<span style={{ color: qualityTextColor(rarity.rarity) }}>
					{rarity.rarity}
				</span>
				<span className="block text-muted-foreground text-xs">
					{formatChance(rarity.secondPerkPct)} with a second perk,{" "}
					{formatChance(rarity.effectPct)} with an effect
				</span>
			</span>
			<span className="shrink-0 text-right text-muted-foreground text-xs tabular-nums">
				{formatChance(rarity.chancePct)}
			</span>
		</li>
	);
}

export function PetOdds({ odds }: { odds: PetOddsResponse }) {
	const each = odds.species[0]?.chancePct;
	return (
		<div className="space-y-1.5">
			<p className="font-medium text-muted-foreground text-xs">
				Chance of each rarity
			</p>
			<div className="rounded-lg bg-muted py-1">
				<ul>
					{odds.rarities.map((rarity) => (
						<Rarity key={rarity.rarity} rarity={rarity} />
					))}
				</ul>
				<p className="flex items-center gap-2 px-3 py-1.5 text-sm">
					<span className="min-w-0 flex-1">
						<span className="text-[#8650AC] dark:text-[#C9A7E0]">Unusual</span>
						<span className="block text-muted-foreground text-xs">
							Of any rarity, with one of {odds.unusual.effects} TF2 effects,
							each as likely as the others
						</span>
					</span>
					<span className="shrink-0 text-right text-muted-foreground text-xs tabular-nums">
						{formatChance(odds.unusual.chancePct)}
					</span>
				</p>
				<details className="px-3 py-1.5 text-sm">
					<summary className="cursor-pointer">
						{odds.species.length} species
						{each === undefined ? "" : `, ${formatChance(each)} each`}
					</summary>
					<ul className="mt-1.5 columns-2 gap-x-4 text-muted-foreground text-xs md:max-h-56 md:overflow-y-auto">
						{odds.species.map(({ id, name }) => (
							<li className="break-words" key={id}>
								{name}
							</li>
						))}
					</ul>
				</details>
			</div>
			<p className="text-muted-foreground text-xs">
				A pet is female in {formatChance(PET_FEMALE_PCT)} of the hatches and
				male in {formatChance(100 - PET_FEMALE_PCT)}.{" "}
				{formatChance(odds.colourPct)} of the species that can be tinted have a
				colour, and {formatChance(odds.skinPct)} of the species with more skins
				have another one. Every pet has a perk, each as likely as the others:{" "}
				{odds.perks.map((perk) => PET_PERK_NAMES[perk]).join(", ")}.
			</p>
		</div>
	);
}
