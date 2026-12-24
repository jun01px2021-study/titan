"use client";

// The backpack of the open slot: every TF2 item the class can put there,
// searchable by name. Its first tile leaves the slot empty: in game the player
// keeps their own Steam item there. An item with no picture yet shows its
// name.

import type { ClassCatalog, TeamId } from "@hype/tf-stage";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { UserIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { ListSearchBox } from "@/components/items/picker/list-bar";
import {
	Tf2EmptyTile,
	Tf2ItemTile,
	Tf2NameTile,
} from "@/components/items/tf2-item-tile";

import { sameItem } from "./gold-items";
import {
	isWeaponSlot,
	type KitItem,
	nextItem,
	SLOTS,
	type SlotId,
} from "./loadout-kit";
import { poolFor, searchPool } from "./loadout-pool";

/** Tiles shown before "Show more": enough to fill the panel twice. */
const PAGE = 96;

const TILE =
	"min-w-0 rounded-xl p-1 outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring aria-pressed:bg-brand/20";

export function Backpack({
	catalog,
	className,
	listClassName,
	onPick,
	pick,
	slot,
	team,
}: {
	catalog: ClassCatalog;
	className?: string;
	/** For the tiles' own box, such as another height. */
	listClassName?: string;
	/** Undefined empties the slot: the player's own item, in game. */
	onPick: (pick: KitItem | undefined) => void;
	/** What the slot holds now. */
	pick: KitItem | undefined;
	slot: SlotId;
	/** The team shown, for the colour a team paint leaves. */
	team: TeamId;
}) {
	const [search, setSearch] = useState("");
	const [shown, setShown] = useState(PAGE);
	const pool = useMemo(() => poolFor(catalog, slot), [catalog, slot]);
	const found = useMemo(() => searchPool(pool, search), [pool, search]);
	const stock = isWeaponSlot(slot) ? catalog.stock[slot] : undefined;
	const slotName = SLOTS.find((entry) => entry.id === slot)?.name ?? slot;

	return (
		<section
			aria-label={`${slotName} items`}
			className={cn("min-w-0", className)}
		>
			<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
				<h2 className="font-display font-extrabold text-xl uppercase leading-none">
					{slotName}
					<span className="ml-2 align-middle font-medium font-sans text-muted-foreground text-sm normal-case">
						{found.length} {found.length === 1 ? "item" : "items"}
					</span>
				</h2>
				<div className="flex w-full sm:w-64">
					<ListSearchBox
						label={`Search ${slotName}`}
						onChange={(next) => {
							setSearch(next);
							setShown(PAGE);
						}}
						placeholder="Search by name"
						value={search}
					/>
				</div>
			</div>
			<div
				className={cn(
					"grid max-h-[26rem] grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-1 overflow-y-auto rounded-2xl bg-muted/50 p-2",
					listClassName
				)}
			>
				{search ? null : (
					<button
						aria-label="Your own Steam item"
						aria-pressed={pick === undefined}
						className={TILE}
						onClick={() => onPick(undefined)}
						title="Your own Steam item"
						type="button"
					>
						<Tf2EmptyTile>
							<span className="flex flex-col items-center gap-1 font-medium text-[11px] leading-tight">
								<UserIcon aria-hidden className="size-5" />
								Your own
							</span>
						</Tf2EmptyTile>
					</button>
				)}
				{found.slice(0, shown).map((item) => {
					const { australium, defindex, entry } = item;
					const isStock = defindex === stock && !australium;
					const picked = pick !== undefined && sameItem(pick, item);
					return (
						<button
							aria-label={isStock ? `${entry.n} (stock)` : entry.n}
							aria-pressed={picked}
							className={TILE}
							key={australium ? `${defindex}-gold` : defindex}
							onClick={() => onPick(nextItem(slot, item, pick))}
							type="button"
						>
							{entry.i ? (
								<Tf2ItemTile
									icon={entry.i}
									name={entry.n}
									paint={picked ? pick?.paint : undefined}
									slot={slotName}
									team={team}
								/>
							) : (
								<Tf2NameTile name={entry.n} />
							)}
						</button>
					);
				})}
				{found.length === 0 ? (
					<p className="col-span-full p-6 text-center text-muted-foreground text-sm">
						{slot === "taunt"
							? "No taunt is called that."
							: `No ${slotName.toLowerCase()} item is called that.`}
					</p>
				) : null}
			</div>
			{found.length > shown ? (
				<Button
					className="mt-2 w-full"
					onClick={() => setShown((count) => count + PAGE * 2)}
					variant="secondary"
				>
					Show more ({found.length - shown} left)
				</Button>
			) : null}
		</section>
	);
}
