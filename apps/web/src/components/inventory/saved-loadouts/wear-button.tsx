"use client";

// Wear on a saved or shared loadout (#2031); on the one the class wears
// already it says so.

import type { PresetLoadout } from "@hype/contracts/tf2-creations/active";
import { Button } from "@hype/ui/components/button";
import { CheckIcon, ShirtIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { samePayload } from "@/components/tf2/loadouts/loadout-payload";
import type { LoadoutSummary } from "@/components/tf2/loadouts/loadout-queries";

/** Whether the class wears this very loadout right now. */
export function isWorn(
	worn: PresetLoadout | null,
	{ payload, slug }: Pick<LoadoutSummary, "payload"> & { slug?: string },
	mine: boolean
): boolean {
	if (!worn) {
		return false;
	}
	return mine && slug
		? worn.saved?.slug === slug && !worn.saved.changed
		: samePayload(worn.payload, payload);
}

export function WearButton({
	label,
	name,
	on,
	onWear,
	verb = "Wear",
	...button
}: Pick<
	ComponentProps<typeof Button>,
	"className" | "disabled" | "size" | "variant"
> & {
	/** In place of the verb. */
	label?: string;
	name: string;
	on: boolean;
	onWear: () => void;
	/** "Try on" where there is no account to wear it on. */
	verb?: string;
}) {
	return (
		<Button
			variant="secondary"
			{...button}
			aria-label={on ? `Wearing ${name}` : `${verb} ${name}`}
			disabled={on || button.disabled}
			onClick={onWear}
		>
			{on ? <CheckIcon aria-hidden /> : <ShirtIcon aria-hidden />}
			{on ? "Wearing" : (label ?? verb)}
		</Button>
	);
}
