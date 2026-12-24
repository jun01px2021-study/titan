import { cn } from "@hype/ui/lib/utils";
import {
	BriefcaseIcon,
	type LucideIcon,
	StarIcon,
	SwordsIcon,
	TargetIcon,
	TimerIcon,
	TrophyIcon,
	UsersIcon,
} from "lucide-react";
import type { CSSProperties } from "react";

import { QualityDot } from "@/components/items/item-image";

import type { ClassTier, ContractKind, HubContract } from "./types";

const DARK_INK = "oklch(0.21 0.02 245)";
const LIGHT_INK = "oklch(0.99 0.004 245)";

/**
 * One colour per kind, the same everywhere on the page: the tab of a card,
 * its bars, its filter chip. The colour never stands alone, the kind is
 * always written next to it.
 */
export const KIND: Record<
	ContractKind,
	{
		color: string;
		Icon: LucideIcon;
		ink: string;
		label: string;
		plural: string;
	}
> = {
	challenge: {
		color: "var(--accent-purple)",
		Icon: TrophyIcon,
		ink: LIGHT_INK,
		label: "Campaign",
		plural: "Campaigns",
	},
	class: {
		color: "var(--accent-red)",
		Icon: SwordsIcon,
		ink: LIGHT_INK,
		label: "Class",
		plural: "Class",
	},
	job: {
		color: "var(--accent-orange)",
		Icon: BriefcaseIcon,
		ink: DARK_INK,
		label: "Market",
		plural: "Market contracts",
	},
	quest: {
		color: "var(--accent-blue)",
		Icon: TargetIcon,
		ink: LIGHT_INK,
		label: "Daily",
		plural: "Daily",
	},
	side: {
		color: "var(--accent-green)",
		Icon: TimerIcon,
		ink: DARK_INK,
		label: "Side",
		plural: "Side",
	},
};

export const TIERS: Record<ClassTier, { name: string; stamp: string }> = {
	grand: { name: "Grand Contract", stamp: "GC" },
	s: { name: "S Class", stamp: "S" },
	ss: { name: "SS Class", stamp: "SS" },
	sss: { name: "SSS Class", stamp: "SSS" },
	year10: { name: "10 Year Contract", stamp: "10Y" },
	year100: { name: "100 Year Contract", stamp: "100Y" },
};

/** `--kind` and `--kind-ink` for everything inside a card or chip. */
export const kindVars = (kind: ContractKind): CSSProperties =>
	({
		"--kind": KIND[kind].color,
		"--kind-ink": KIND[kind].ink,
	}) as CSSProperties;

/**
 * What a contract is called on its tag: "Market", "Daily", "S Class", or
 * "Team" for a team contract (#1251).
 */
export const kindLabel = (
	c: Pick<HubContract, "kind" | "tier"> & Partial<Pick<HubContract, "team">>
): string => {
	if (c.team) {
		return "Team";
	}
	return c.tier ? TIERS[c.tier].name : KIND[c.kind].label;
};

/**
 * The folder tab at the top of a card. Needs `kindVars` on a parent. A team
 * contract (#1251) reads "Team" with the team icon instead of its kind. A daily
 * contract with a rarity (#193) says it after its kind, in place of "Hard".
 */
export function KindTab({
	contract,
	className,
}: {
	contract: Pick<HubContract, "hard" | "kind" | "rarity" | "team" | "tier">;
	className?: string;
}) {
	const Icon = contract.team ? UsersIcon : KIND[contract.kind].Icon;
	return (
		<span
			className={cn(
				"inline-flex h-6 items-center gap-1.5 rounded-b-md bg-(--kind) px-2 font-display font-extrabold text-(--kind-ink) text-[13px] uppercase leading-none tracking-wide",
				className
			)}
		>
			<Icon aria-hidden="true" className="size-3.5" />
			{kindLabel(contract)}
			{contract.hard ? <span className="opacity-80">· Hard</span> : null}
			{contract.rarity ? (
				<>
					<QualityDot
						className="ring-(--kind-ink) ring-1"
						quality={contract.rarity}
					/>
					{contract.rarity}
				</>
			) : null}
		</span>
	);
}

/** Difficulty as the in-game stars, with the number for screen readers. */
export function Stars({ level }: { level: number }) {
	if (level <= 0) {
		return null;
	}
	return (
		<span className="inline-flex items-center gap-px">
			<span className="sr-only">Difficulty {level} of 5</span>
			{[1, 2, 3, 4, 5].map((n) => (
				<StarIcon
					aria-hidden="true"
					className={cn(
						"size-3",
						n <= level
							? "fill-(--kind) text-(--kind)"
							: "text-muted-foreground/40"
					)}
					key={n}
				/>
			))}
		</span>
	);
}
