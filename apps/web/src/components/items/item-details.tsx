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
	ItemUseKind,
	ItemWeapon,
	WeaponTier,
} from "@hype/contracts/item-details";
import type { ItemHold } from "@hype/contracts/item-hold";
import { sourceHref, sourceLine } from "@hype/contracts/item-source";
import { quoted } from "@hype/contracts/item-tags";
import { strangeLine } from "@hype/contracts/strange";
import type { WeaponWear } from "@hype/contracts/weapon-wear";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { CheckIcon, ClockIcon, XIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { INVENTORY_KEY } from "@/components/inventory/hooks";
import { ItemLevelLine } from "@/components/items/item-level-line";
import { WeaponFromLine } from "@/components/items/weapon-from";
import { WeaponWearLine } from "@/components/items/weapon-wear";
import { type StatLine, StatLines } from "@/components/tf2/stat-lines";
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

/** "72% roll, +5% to +20%", or what a stat without a range is. */
export const rollNote = ({ quality, range, special }: ItemRoll): string => {
	const roll = range ? `${Math.round(quality * 100)}% roll, ${range}` : "";
	return [special ? "Special" : "", roll].filter(Boolean).join(", ");
};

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
	const size = tip ? "text-[13px]" : undefined;
	const held = weapon.held ?? [];
	const rolls = weapon.rolls ?? [];
	const rolled = new Set(rolls.map(({ text }) => text));
	// The rolled stats (#1838) first, each with how good it is in its range;
	// what the TF2 weapon itself has goes under them.
	const stats: StatLine[] = [
		...rolls.map((roll) => ({
			note: rollNote(roll),
			text: roll.text,
			tone: roll.tone,
		})),
		...weapon.stats.filter(({ text }) => !rolled.has(text)),
	];
	return (
		<div
			className={cn(
				tip ? "mt-2 text-[13px] leading-snug" : "max-w-md text-sm leading-snug",
				className
			)}
		>
			{stats.length > 0 ? (
				<StatLines className={size} onPanel={tip} stats={stats} />
			) : null}
			{held.length > 0 ? (
				<div className="mt-2">
					<p className="mb-0.5 font-semibold">{heldTitle(weapon.tier)}</p>
					<StatLines
						className={size}
						label={heldTitle(weapon.tier)}
						onPanel={tip}
						stats={held}
					/>
				</div>
			) : null}
			<p
				className={cn(
					"mt-1 text-xs",
					tip ? "text-[#a49a8a]" : "text-muted-foreground"
				)}
			>
				{weapon.fits}.
				{weapon.from
					? null
					: ` ${WEAPON_SOURCES[weapon.source] ?? "From MvM"}.`}
			</p>
			{weapon.from ? (
				<WeaponFromLine from={weapon.from} source={weapon.source} tip={tip} />
			) : null}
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

/** A label, what it says, and the page that shows it. */
type Fact = [label: string, value: string, href?: string | null];

/** What the copy is and belongs to. The window has the level and effect as badges. */
const factsOf = (details: ItemDetails, place: DetailsPlace): Fact[] => {
	const facts: [string, string | null, (string | null)?][] = [
		["Collection book", details.collection],
		["Season", details.season],
	];
	if (details.earned) {
		facts.push([
			"How you got it",
			sourceLine(details.earned),
			sourceHref(details.earned),
		]);
	}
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
	return facts.filter((fact): fact is Fact => fact[1] !== null);
};

/**
 * Level progress, wear, uses and facts of one copy; a weapon's stats are `WeaponStats`, which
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
	// Only a copy that gains levels while worn has XP (#300).
	const progress =
		typeof details?.level === "number" && typeof details.levelXp === "number"
			? { level: details.level, xp: details.levelXp }
			: null;
	const lineClass = tip
		? "mx-auto w-48 text-[13px] leading-tight"
		: "w-full max-w-64 text-sm";
	if (
		!(shownWear || hold || progress) &&
		uses.length === 0 &&
		facts.length === 0
	) {
		return null;
	}
	return (
		<div className={cn("grid", tip ? "mt-2.5 gap-2" : "gap-3", className)}>
			{hold ? <HoldMark hold={hold} tip={tip} /> : null}
			{progress ? (
				<ItemLevelLine
					className={lineClass}
					hint={!tip}
					level={progress.level}
					xp={progress.xp}
				/>
			) : null}
			<WeaponWearLine className={lineClass} wear={shownWear} />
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
					{facts.map(([label, value, href]) => (
						<div className="flex gap-1.5" key={label}>
							<dt className="text-muted-foreground">{label}</dt>
							<dd className="font-medium">
								{href ? (
									<Link
										className="underline underline-offset-4"
										href={href as Route}
										prefetch={false}
									>
										{value}
									</Link>
								) : (
									value
								)}
							</dd>
						</div>
					))}
				</dl>
			) : null}
		</div>
	);
}
