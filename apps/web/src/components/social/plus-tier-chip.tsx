"use client";

import { type PlusTierId, tierById } from "@hype/contracts/plus-tiers";

import { PlusCrest } from "@/components/commerce/plus-crest";
import { formatTenure } from "@/components/commerce/plus-loyalty-model";

/**
 * A player's Titan+ loyalty crest in the profile's levels row (#534), laid out
 * like the donor chip beside it: the crest, "Titan+", then the tier's name.
 * The tooltip says how long that tier takes, not how long this player has had
 * Titan+. Shown while their Titan+ runs.
 */
export function PlusTierChip({ tier }: { tier: PlusTierId }) {
	const { months, name } = tierById(tier);
	const label = `${name} crest: ${formatTenure(months)} or more with Titan+`;
	return (
		<span
			className="inline-flex min-h-6 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl bg-muted py-1 pr-2.5 pl-1.5 text-xs leading-4"
			data-plus-tier={tier}
			title={label}
		>
			<PlusCrest size={20} tier={tier} />
			<span
				aria-hidden="true"
				className="whitespace-nowrap text-muted-foreground"
			>
				Titan+
			</span>
			<span
				aria-hidden="true"
				className="whitespace-nowrap font-medium text-foreground"
			>
				{name}
			</span>
			<span className="sr-only">{label}</span>
		</span>
	);
}
