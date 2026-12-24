"use client";

// Every weapon of a balance list with its live stats, below the votes
// (#1785): search it, pick a class and slot, or start a vote from a weapon.
import {
	type BalanceListId,
	isBanList,
	isTextList,
	listItemName,
} from "@hype/contracts/balance/lists";
import { filterByWords } from "@hype/contracts/search-words";
import { Badge } from "@hype/ui/components/badge";
import { Button, buttonVariants } from "@hype/ui/components/button";
import { Label } from "@hype/ui/components/label";
import { ListReset } from "@hype/ui/components/list-reset";
import { OptionSelect } from "@hype/ui/components/option-select";
import { Switch } from "@hype/ui/components/switch";
import { useListMemory } from "@hype/ui/hooks/use-list-memory";
import { defineList, flag, oneOf } from "@hype/ui/lib/list-memory";
import { cn } from "@hype/ui/lib/utils";
import Link from "next/link";
import { useDeferredValue, useId, useState } from "react";

import { SearchField } from "@/components/admin/kit/controls";
import { CLASSES } from "@/components/tf2/classes";
import { StatLines } from "@/components/tf2/stat-lines";
import type { OverviewWeapon } from "@/lib/balance/overview";
import { countLabel } from "@/lib/format";

import { openVotesHref, suggestHref } from "./suggestions/vote-links";
import { WeaponTile } from "./weapon-tile";

const PAGE = 48;
const TOUCH = "max-sm:h-11 pointer-coarse:h-11";
const ANY = "any";

const CLASS_OPTIONS = [
	{ label: "All classes", value: ANY },
	...CLASSES.map(({ id, name }) => ({ label: name, value: id as string })),
];
const SLOT_OPTIONS = [
	{ label: "All slots", value: ANY },
	{ label: "Primary", value: "primary" },
	{ label: "Secondary", value: "secondary" },
	{ label: "Melee", value: "melee" },
	{ label: "Other", value: "other" },
];

const OVERVIEW_LIST = defineList("balance-weapons", {
	class: oneOf(
		CLASS_OPTIONS.map(({ value }) => value),
		ANY
	),
	slot: oneOf(
		SLOT_OPTIONS.map(({ value }) => value),
		ANY
	),
	voted: flag(),
});

const textOf = ({ name, search, stats }: OverviewWeapon) =>
	[name, ...stats.map(({ text }) => text), search].join(" ");

/** Whether it is a weapon of the class in that slot. */
const fitsIn = (weapon: OverviewWeapon, cls: string, slot: string) =>
	weapon.fits.some((fit) => {
		const [itsClass, itsSlot] = fit.split(" ");
		return (
			(cls === ANY || cls === itsClass) && (slot === ANY || slot === itsSlot)
		);
	});

/** What a weapon does now; of a ban or a subtitle one plain sentence. */
function Now({
	list,
	stats,
}: {
	list: BalanceListId;
	stats: OverviewWeapon["stats"];
}) {
	if (stats.length > 0 && !(isBanList(list) || isTextList(list))) {
		return <StatLines stats={stats} />;
	}
	const none = isBanList(list) ? "Allowed" : "Same as in normal TF2";
	return (
		<p className="break-words text-muted-foreground text-sm">
			{stats.map(({ text }) => text).join(" · ") || none}
		</p>
	);
}

/** One weapon or subtitle as it is now, with the ways to its votes. */
export function OverviewCard({
	list,
	weapon: { id, name, open, stats, voted },
}: {
	list: BalanceListId;
	weapon: OverviewWeapon;
}) {
	return (
		<li className="flex min-w-0 flex-col gap-2 rounded-xl bg-card p-3">
			<div className="flex min-w-0 gap-3">
				<WeaponTile id={id} />
				<div className="grid min-w-0 flex-1 content-start gap-1.5">
					<div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
						<h3 className="min-w-0 break-words font-medium text-sm">{name}</h3>
						{voted ? <Badge variant="secondary">Changed by votes</Badge> : null}
					</div>
					<Now list={list} stats={stats} />
				</div>
			</div>
			<div className="mt-auto flex flex-wrap justify-end gap-2">
				{open.length > 0 ? (
					<Link
						className={cn(
							buttonVariants({ size: "sm", variant: "secondary" }),
							TOUCH
						)}
						href={openVotesHref(list, id, open)}
						prefetch={false}
					>
						{open.length > 1
							? `See ${open.length} open votes`
							: "See open vote"}
					</Link>
				) : null}
				<Link
					aria-label={`Suggest a change of ${listItemName(list, name)}`}
					className={cn(
						buttonVariants({ size: "sm", variant: "outline" }),
						TOUCH
					)}
					href={suggestHref(list, id)}
					prefetch={false}
				>
					Suggest a change
				</Link>
			</div>
		</li>
	);
}

export function WeaponOverview({
	list,
	weapons,
}: {
	list: BalanceListId;
	weapons: readonly OverviewWeapon[];
}) {
	const votedId = useId();
	const bans = isBanList(list);
	const [search, setSearch] = useState("");
	const [limit, setLimit] = useState(PAGE);
	const { changed, pending, reset, set, values } = useListMemory(OVERVIEW_LIST);
	const query = useDeferredValue(search);
	const shown = filterByWords(weapons, query, textOf).filter(
		(weapon) =>
			(!values.voted || weapon.voted) &&
			fitsIn(weapon, values.class, values.slot)
	);
	const votes = weapons.reduce((sum, { open }) => sum + open.length, 0);
	const byVotes = weapons.filter(({ voted }) => voted).length;
	const pick = (change: Partial<typeof values>) => {
		set(change);
		setLimit(PAGE);
	};
	return (
		<section aria-labelledby="weapons" className="mt-10 space-y-4">
			<div>
				<h2 className="scroll-mt-20 font-semibold text-xl" id="weapons">
					{bans
						? "Every weapon, banned or allowed now"
						: "Every weapon and its stats now"}
				</h2>
				<p className="text-muted-foreground text-sm">
					{[
						countLabel(weapons.length, "weapon"),
						countLabel(votes, "open vote"),
						`${byVotes} changed by votes`,
					].join(" · ")}
				</p>
			</div>
			<div
				className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 p-2"
				{...pending}
			>
				<SearchField
					className="max-sm:basis-full max-sm:[&_input]:h-11"
					label="Search weapons"
					onChange={(next) => {
						setSearch(next);
						setLimit(PAGE);
					}}
					placeholder={bans ? "Weapon, or banned" : "Weapon or stat"}
					value={search}
				/>
				<div className="max-sm:flex-1">
					<OptionSelect
						aria-label="Class"
						className="sm:w-36"
						onValueChange={(next) => pick({ class: next })}
						options={CLASS_OPTIONS}
						value={values.class}
					/>
				</div>
				<div className="max-sm:flex-1">
					<OptionSelect
						aria-label="Slot"
						className="sm:w-36"
						onValueChange={(next) => pick({ slot: next })}
						options={SLOT_OPTIONS}
						value={values.slot}
					/>
				</div>
				<div className="flex h-11 items-center gap-2 px-1">
					<Switch
						checked={values.voted}
						id={votedId}
						onCheckedChange={(next) => pick({ voted: next })}
					/>
					<Label htmlFor={votedId}>Changed by votes</Label>
				</div>
				<ListReset
					changed={changed || search !== ""}
					className={TOUCH}
					onReset={() => {
						setSearch("");
						setLimit(PAGE);
						reset();
					}}
				/>
			</div>
			<div className="space-y-3" {...pending}>
				<p
					aria-live="polite"
					className="text-muted-foreground text-sm"
					role="status"
				>
					{shown.length === weapons.length
						? null
						: `${shown.length} of ${countLabel(weapons.length, "weapon")}`}
				</p>
				{shown.length === 0 ? (
					<p className="rounded-xl bg-muted/40 p-6 text-center text-sm">
						{values.voted && byVotes === 0
							? "No vote has changed a weapon of this list yet."
							: "No weapon fits this search and these filters."}
					</p>
				) : null}
				<ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
					{shown.slice(0, limit).map((weapon) => (
						<OverviewCard key={weapon.id} list={list} weapon={weapon} />
					))}
				</ul>
				{shown.length > limit ? (
					<Button
						className={TOUCH}
						onClick={() => setLimit(limit + PAGE)}
						variant="outline"
					>
						Show more
					</Button>
				) : null}
			</div>
		</section>
	);
}
