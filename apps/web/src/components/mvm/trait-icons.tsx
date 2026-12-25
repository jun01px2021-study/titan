"use client";

// A robot's traits as a row of icons (#1618): giant, crits, resistances,
// ÜberCharge, its weapon limit, the bomb and Rafmod, each with a tip. They
// also stand inside a card's button, so they are no buttons themselves.

import { cn } from "@hype/ui/lib/utils";
import { Tip } from "@/components/mvm/options/tip";
import type { RobotTrait, TraitSum } from "@/lib/mvm/robot-traits";
import { OptionIcon } from "./options/look";
import { RafmodMark } from "./options/rafmod-mark";

const MAX_ICONS = 6;
const MAX_NAMES = 4;

/** "Glow, Sound and 2 more". */
function listed(names: readonly string[]): string {
	const more = names.length - MAX_NAMES;
	return more > 0
		? `${names.slice(0, MAX_NAMES).join(", ")} and ${more} more`
		: names.join(", ");
}

function TraitIcon({ trait }: { trait: RobotTrait }) {
	return (
		<Tip text={trait.tip ? `${trait.label}. ${trait.tip}` : trait.label}>
			<span className="inline-flex shrink-0">
				<OptionIcon group={trait.group} />
				<span className="sr-only">{trait.label}</span>
			</span>
		</Tip>
	);
}

/** The traits a card has room for; the rest is a number with their names. */
export function TraitIcons({
	className,
	sum: { rafmod, traits },
}: {
	className?: string;
	sum: TraitSum;
}) {
	const main = traits.filter((trait) => trait.main);
	const shown = main.slice(0, MAX_ICONS);
	const rest = [
		...main.slice(MAX_ICONS),
		...traits.filter((trait) => !trait.main),
	].map(({ label }) => label);
	if (traits.length === 0 && rafmod.length === 0) {
		return null;
	}
	return (
		<span
			className={cn("flex min-w-0 flex-wrap items-center gap-1", className)}
		>
			{shown.map((trait) => (
				<TraitIcon key={trait.label} trait={trait} />
			))}
			{rest.length > 0 ? (
				<Tip text={rest.join(", ")}>
					<span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-tint-strong px-1 text-xs tabular-nums">
						<span aria-hidden>+{rest.length}</span>
						<span className="sr-only">{rest.join(", ")}</span>
					</span>
				</Tip>
			) : null}
			{rafmod.length > 0 ? (
				<RafmodMark
					className="size-6"
					tip={`Uses Rafmod settings: ${listed(rafmod)}.`}
				/>
			) : null}
		</span>
	);
}
