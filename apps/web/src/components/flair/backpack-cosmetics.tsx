"use client";

import { plainText } from "@hype/contracts/colour-codes";
import {
	FLAIR,
	FLAIR_KIND_LABEL,
	type FlairKind,
	type FlairLoadout,
	shownFlair,
} from "@hype/contracts/flair-catalog";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import Link from "next/link";
import type { ReactNode } from "react";
import { useMe } from "@/hooks/use-me";

import { Swatch } from "./flair-preview";
import { ChoiceTile } from "./look-tiles";
import { ProfileLook } from "./profile-look";
import { useMyFlair } from "./use-my-flair";

interface EarnedLooksProps {
	equipped: FlairLoadout;
	/** Looks with a store item that the player has no copy of (#438). */
	kept?: ReadonlySet<string>;
	/** Only this kind of look; all of them without one. */
	kind?: string;
	onWear: (kind: FlairKind, itemId: string | null) => void;
	owned: ReadonlySet<string>;
	/** The viewer's SteamID64 (draws their own flair even with others off). */
	owner: string;
	pending?: boolean;
	search?: string;
}

const NONE: ReadonlySet<string> = new Set();

/** Earned by playing and never an item: no copy of it is in the inventory. */
const isEarnedOnly = (id: string): boolean =>
	siteItemLegacyId({ id, source: "flair" }) === null;

/**
 * The looks the player owns without a copy, so the grid cannot list them;
 * a click wears one or takes it off. Nothing when there are none.
 */
function EarnedLooks({
	equipped,
	kept = NONE,
	kind,
	onWear,
	owned,
	owner,
	pending = false,
	search = "",
}: EarnedLooksProps) {
	const needle = search.trim().toLowerCase();
	const items = FLAIR.filter(
		(item) =>
			owned.has(item.id) &&
			(isEarnedOnly(item.id) || kept.has(item.id)) &&
			(!kind || item.kind === kind) &&
			plainText(item.name).toLowerCase().includes(needle)
	);
	if (items.length === 0) {
		return null;
	}
	const shown = shownFlair(equipped);
	const worn = items.filter((item) => shown[item.kind] === item.id).length;
	return (
		<section aria-labelledby="earned-looks" className="mt-6 space-y-3">
			<div className="flex flex-wrap items-end justify-between gap-2 text-muted-foreground text-xs">
				<div className="space-y-1">
					<h2
						className="font-semibold text-base text-foreground"
						id="earned-looks"
					>
						Earned looks
					</h2>
					<p>
						{items.length} earned by playing · {worn} worn. Click one to wear it
						or take it off.
					</p>
				</div>
				<Link
					className="font-medium text-foreground underline-offset-4 hover:underline"
					href="/loadout/website#look"
				>
					Open the Loadout
				</Link>
			</div>
			<div className="flex flex-wrap gap-2">
				{items.map((item) => {
					const on = shown[item.kind] === item.id;
					return (
						<ChoiceTile
							disabled={pending}
							key={item.id}
							name={plainText(item.name)}
							note={on ? "Worn" : FLAIR_KIND_LABEL[item.kind]}
							onClick={() => onWear(item.kind, on ? null : item.id)}
							quality={item.quality}
							selected={on}
						>
							<span className="block w-full">
								<Swatch item={item} kind={item.kind} owner={owner} />
							</span>
						</ChoiceTile>
					);
				})}
			</div>
		</section>
	);
}

/**
 * The inventory's Site Look category: the player's items (`children`, the same
 * grid as every category), the looks they earned under it, and beside them
 * `look`, the player as others see them with the slots to change (#1525). On
 * phones the look comes first.
 */
export function BackpackCosmeticsView({
	children,
	look,
	...earned
}: EarnedLooksProps & { children?: ReactNode; look: ReactNode }) {
	return (
		<div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<aside className="min-w-0 lg:sticky lg:top-20 lg:order-last lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto">
				{look}
			</aside>
			<div className="min-w-0">
				{children}
				<EarnedLooks {...earned} />
			</div>
		</div>
	);
}

/** The Site Look category of the signed-in player's own inventory. */
export function BackpackCosmetics({
	children,
	earned,
	...view
}: {
	children: ReactNode;
	/** Off while a filter is on that only items have, such as the rarity. */
	earned: boolean;
	kind?: string;
	search?: string;
}) {
	const { data: me } = useMe();
	const { equip, mine } = useMyFlair();
	return (
		<BackpackCosmeticsView
			{...view}
			equipped={mine.data?.equipped ?? {}}
			kept={new Set(mine.data?.kept)}
			look={<ProfileLook panel />}
			onWear={(kind, itemId) => equip.mutate({ itemId, kind })}
			owned={earned && mine.data ? new Set(mine.data.owned) : NONE}
			owner={me?.profile?.steamId ?? ""}
		>
			{children}
		</BackpackCosmeticsView>
	);
}
