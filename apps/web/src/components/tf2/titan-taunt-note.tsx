"use client";

// What the TF2 loadout says about the Titan taunts in it (#2014). One has
// nothing to set: the look and the effect are those of the player's own copy.

import { TAUNT_ITEM_TYPE } from "@hype/contracts/taunt-type";
import { titanTauntOf } from "@hype/contracts/taunts";
import type { Route } from "next";
import Link from "next/link";

import { useMe } from "@/hooks/use-me";

import type { Kit } from "./loadout-kit";
import { TAUNT_SLOTS } from "./taunt-slots";
import { useOwnedTaunts } from "./use-owned-taunts";

const SHOP_HREF =
	`/shop?category=${encodeURIComponent(TAUNT_ITEM_TYPE)}` as Route;

/** Under the list, in place of the choices TF2's own taunts have. */
export function TitanTauntNote({ defindex }: { defindex: number }) {
	const effect = useOwnedTaunts(true)?.get(defindex);
	return (
		<p className="text-pretty text-muted-foreground text-sm">
			A Titan taunt: it plays on Titan's servers.
			{effect ? ` Your copy is Unusual, so it plays with ${effect}.` : ""}
		</p>
	);
}

/** The Titan taunts of someone else's loadout that the player does not have:
 * they are not saved with it. */
export function MissingTaunts({ kit }: { kit: Kit }) {
	const titan = TAUNT_SLOTS.flatMap((slot) => {
		const defindex = kit[slot]?.defindex;
		const name = defindex ? titanTauntOf(defindex)?.name : undefined;
		return defindex && name ? [{ defindex, name }] : [];
	});
	const { data: me, isPending } = useMe();
	const owned = useOwnedTaunts(titan.length > 0);
	if (isPending || (me && !owned)) {
		return null;
	}
	const missing = titan.filter(({ defindex }) => !owned?.has(defindex));
	return missing.length > 0 ? (
		<p className="text-pretty text-muted-foreground text-sm">
			You don't own {missing.map(({ name }) => name).join(", ")} yet, so{" "}
			{missing.length === 1 ? "it stays" : "they stay"} out of a loadout you
			save.{" "}
			<Link
				className="text-foreground underline underline-offset-4"
				href={SHOP_HREF}
				prefetch={false}
			>
				See the taunts in the shop
			</Link>
		</p>
	) : null;
}
