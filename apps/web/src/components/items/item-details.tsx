"use client";

// The details of one copy (#1651): a kept weapon's stats and wear, what can
// be done with the copy and why not, and what it belongs to. One component
// for the item page, the item window and the hover card; `place` picks how
// much of it fits. The server works everything out (@hype/contracts
// item-details), so the three always say the same.
import type {
	ItemDetails,
	ItemDetailsResponse,
	ItemRoll,
	ItemStat,
	ItemUseKind,
	ItemWeapon,
	WeaponTier,
} from "@hype/contracts/item-details";
import type { ItemHold } from "@hype/contracts/item-hold";
import { quoted } from "@hype/contracts/item-tags";
import { strangeLine } from "@hype/contracts/strange";
import type { WeaponWear } from "@hype/contracts/weapon-wear";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { CheckIcon, ClockIcon, XIcon } from "lucide-react";

import { INVENTORY_KEY } from "@/components/inventory/hooks";
import { WeaponWearLine } from "@/components/items/weapon-wear";
import { api } from "@/lib/api-client";

/** Where the block is shown. */
export type DetailsPlace = "page" | "popover" | "window";

const STALE_MS = 30_000;

/** The details of the copy with this serial, for the hover card. */
export function useItemDetails(serial: number | null | undefined) {
	const enabled = typeof serial === "number" && serial > 0;
	const { data, isPending } = useQuery({
		enabled,
		queryFn: () =>
			api.get<ItemDetailsResponse>(`/api/items/history/${serial}/details`),
		queryKey: [...INVENTORY_KEY, "details", serial],
		staleTime: STALE_MS,
	});
	return { details: data?.details ?? null, loading: enabled && isPending };
}

/** Where a custom weapon came from. */
export const WEAPON_SOURCES: Record<string, string> = {
	chest: "Unboxed from a chest",
	find: "Found while playing",
	giant: "From a giant robot",
	legend: "From a Legend",
	robot: "From a robot",
	titan: "From Titan",
};

/** TF2's blue and red, dark enough to read on the light site. */
export const STAT_TONES: Record<ItemStat["tone"], string> = {
	bad: "text-red-700 dark:text-red-400",
	good: "text-sky-700 dark:text-sky-300",
	plain: "text-foreground",
};

/** The hover card is TF2's own dark panel, with the game's exact colours. */
const TIP_TONES: Record<ItemStat["tone"], string> = {
	bad: "text-[#ff4040]",
	good: "text-[#99ccff]",
	plain: "",
};

/** The tiers that give the player something while the weapon is in their hands. */
const HELD_TIERS: Partial<Record<WeaponTier, string>> = {
	exotic: "Exotic",
	mythic: "Mythic",
};

/** "While held (Mythic)". */
export const heldTitle = (tier: WeaponTier | undefined): string => {
	const name = tier ? HELD_TIERS[tier] : undefined;
	return name ? `While held (${name})` : "While held";
};

function StatList({
	label,
	stats,
	tones,
}: {
	label: string;
	stats: readonly ItemStat[];
	tones: Record<ItemStat["tone"], string>;
}) {
	return (
		<ul aria-label={label} className="grid gap-0.5">
			{stats.map((stat) => (
				<li
					className={cn("text-balance", tones[stat.tone])}
					data-tone={stat.tone}
					key={stat.text}
				>
					{stat.text}
				</li>
			))}
		</ul>
	);
}

/** "72% roll, +5% to +20%", or what a stat without a range is. */
export const rollNote = ({ quality, range, special }: ItemRoll): string => {
	const roll = range ? `${Math.round(quality * 100)}% roll, ${range}` : "";
	return [special ? "Special" : "", roll].filter(Boolean).join(", ");
};

/** The rolled stats (#1838), each with how good it is in its range. */
function RollList({
	rolls,
	tip,
}: {
	rolls: readonly ItemRoll[];
	tip: boolean;
}) {
	const tones = tip ? TIP_TONES : STAT_TONES;
	return (
		<ul aria-label="Rolled stats" className="grid gap-1">
			{rolls.map((roll) => {
				const note = rollNote(roll);
				return (
					<li
						className={cn("text-balance", tones[roll.tone])}
						data-tone={roll.tone}
						key={roll.text}
					>
						{roll.text}
						{note ? (
							<span
								className={cn(
									"block text-xs tabular-nums",
									tip ? "text-[#a49a8a]" : "text-muted-foreground"
								)}
							>
								{note}
							</span>
						) : null}
					</li>
				);
			})}
		</ul>
	);
}

/**
 * What this weapon does, in TF2's words, right under its name, and
 * below that what a Mythic or Exotic one gives the player while in hand.
 */
export function WeaponStats({
	className,
	place,
	weapon,
}: {
	className?: string;
	place: DetailsPlace;
	weapon: ItemWeapon | null | undefined;
}) {
	if (!weapon) {
		return null;
	}
	const tip = place === "popover";
	const tones = tip ? TIP_TONES : STAT_TONES;
	const held = weapon.held ?? [];
	const rolls = weapon.rolls ?? [];
	const rolled = new Set(rolls.map(({ text }) => text));
	// What the TF2 weapon itself has goes under the rolled ones.
	const stats = weapon.stats.filter(({ text }) => !rolled.has(text));
	return (
		<div
			className={cn(
				tip ? "mt-2 text-[13px] leading-snug" : "text-sm leading-snug",
				className
			)}
		>
			{rolls.length > 0 ? <RollList rolls={rolls} tip={tip} /> : null}
			{stats.length > 0 ? (
				<div className={rolls.length > 0 ? "mt-1.5" : undefined}>
					<StatList label="Weapon stats" stats={stats} tones={tones} />
				</div>
			) : null}
			{held.length > 0 ? (
				<div className="mt-2">
					<p className="mb-0.5 font-semibold">{heldTitle(weapon.tier)}</p>
					<StatList label={heldTitle(weapon.tier)} stats={held} tones={tones} />
				</div>
			) : null}
			<p
				className={cn(
					"mt-1 text-xs",
					tip ? "text-[#a49a8a]" : "text-muted-foreground"
				)}
			>
				{weapon.fits}. {WEAPON_SOURCES[weapon.source] ?? "From MvM"}.
			</p>
		</div>
	);
}

/** Three grey lines in the hover card while a weapon's stats load. */
export function WeaponStatsLoading() {
	return (
		<div aria-hidden="true" className="mt-2 grid justify-items-center gap-1.5">
			{["w-44", "w-36", "w-40"].map((width) => (
				<span
					className={cn("h-2.5 animate-pulse rounded bg-current/15", width)}
					key={width}
				/>
			))}
		</div>
	);
}

const USE_LABELS: Record<ItemUseKind, string> = {
	craft: "Craft",
	delete: "Delete",
	gift: "Gift",
	market: "Market",
	shop: "Sell to shop",
	trade: "Trade",
};

/** Yes or no for each thing a player can do with the copy. */
function Uses({
	place,
	uses,
}: {
	place: DetailsPlace;
	uses: ItemDetails["uses"];
}) {
	const tip = place === "popover";
	return (
		<ul
			aria-label="What you can do with it"
			className={cn(
				"flex flex-wrap",
				tip
					? "justify-center gap-x-2.5 gap-y-1 text-xs"
					: "gap-1.5 font-semibold text-xs"
			)}
		>
			{uses.map((use) => {
				const Icon = use.allowed ? CheckIcon : XIcon;
				return (
					<li
						className={cn(
							"inline-flex items-center gap-1",
							tip ? null : "rounded-full px-2.5 py-1",
							tip && !use.allowed && "opacity-55",
							!tip && use.allowed && "bg-success/15 text-success",
							!(tip || use.allowed) && "bg-tint text-muted-foreground"
						)}
						data-allowed={use.allowed}
						key={use.kind}
					>
						<Icon aria-hidden="true" className="size-3.5 shrink-0" />
						{USE_LABELS[use.kind]}
						<span className="sr-only">{use.allowed ? ": yes" : ": no"}</span>
					</li>
				);
			})}
		</ul>
	);
}

/** "On hold" with its reason and end time (#483). */
function HoldMark({ hold, tip }: { hold: ItemHold; tip: boolean }) {
	return (
		<p
			className={cn(
				"flex items-start gap-1.5",
				tip
					? "text-left text-[13px] leading-snug"
					: "rounded-md bg-warning/15 px-2.5 py-1.5 text-sm"
			)}
			data-hold={hold.reason}
		>
			<ClockIcon
				aria-hidden="true"
				className="mt-0.5 size-3.5 shrink-0 text-warning"
			/>
			<span>{hold.text}</span>
		</p>
	);
}

/** What the copy is and belongs to. The window has the level and effect as badges. */
const factsOf = (
	details: ItemDetails,
	place: DetailsPlace
): [string, string][] => {
	const facts: [string, string | null][] = [
		["Collection book", details.collection],
		["Season", details.season],
	];
	if (place === "page") {
		facts.unshift(
			["Name", details.customName ? quoted(details.customName) : null],
			["Description", details.customText ? quoted(details.customText) : null],
			["Level", details.level === null ? null : String(details.level)],
			["Strange", details.strange ? strangeLine(details.strange) : null],
			["Unusual effect", details.unusual],
			["Paint", details.paint],
			[
				"Title size",
				details.titleSize === null ? null : `${details.titleSize}%`,
			]
		);
	}
	return facts.filter((fact): fact is [string, string] => fact[1] !== null);
};

/**
 * Wear, uses and facts of one copy; a weapon's stats are `WeaponStats`, which
 * goes under the name. `wear` is what the place knew before the details came.
 */
export function ItemDetailsBlock({
	className,
	details,
	place,
	wear,
}: {
	className?: string;
	details: ItemDetails | null | undefined;
	place: DetailsPlace;
	wear?: WeaponWear | null;
}) {
	const shownWear = details?.wear ?? wear;
	const uses = details?.uses ?? [];
	const hold = details?.hold ?? null;
	const tip = place === "popover";
	// The hold has its own mark: not a second time under the uses.
	const notes = tip
		? []
		: [...new Set(uses.flatMap((use) => (use.note ? [use.note] : [])))].filter(
				(note) => note !== hold?.text
			);
	const facts = details && !tip ? factsOf(details, place) : [];
	if (!(shownWear || hold) && uses.length === 0 && facts.length === 0) {
		return null;
	}
	return (
		<div className={cn("grid", tip ? "mt-2.5 gap-2" : "gap-3", className)}>
			{hold ? <HoldMark hold={hold} tip={tip} /> : null}
			<WeaponWearLine
				className={
					tip
						? "mx-auto w-48 text-[13px] leading-tight"
						: "w-full max-w-64 text-sm"
				}
				wear={shownWear}
			/>
			{uses.length > 0 ? <Uses place={place} uses={uses} /> : null}
			{notes.length > 0 ? (
				<ul className="grid gap-0.5 text-muted-foreground text-sm">
					{notes.map((note) => (
						<li key={note}>{note}</li>
					))}
				</ul>
			) : null}
			{facts.length > 0 ? (
				<dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
					{facts.map(([label, value]) => (
						<div className="flex gap-1.5" key={label}>
							<dt className="text-muted-foreground">{label}</dt>
							<dd className="font-medium">{value}</dd>
						</div>
					))}
				</dl>
			) : null}
		</div>
	);
}
