"use client";

import { plainText } from "@hype/contracts/colour-codes";
import type { FlairSeasonProgress } from "@hype/contracts/flair";
import {
	type FlairKind,
	type FlairLoadout,
	findFlairItem,
} from "@hype/contracts/flair-catalog";
import { Skeleton } from "@hype/ui/components/skeleton";
import { PlusIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";
import { useWardrobeOwned } from "@/components/commerce/use-site-shop";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { useMe } from "@/hooks/use-me";

import { AvatarSlot } from "./avatar-slot";
import {
	FlairPicture,
	FlairPreview,
	type FlairSelf,
	seasonProgressMap,
} from "./flair-preview";
import { LOOK_GROUPS, type LookSlot, slotLabel } from "./look-slots";
import { SlotTile } from "./look-tiles";
import { useMyFlair } from "./use-my-flair";

/**
 * The profile look in the Loadout's Site part: Flair (hats, frames,
 * backdrops, names, banners, effects) and the Wardrobe kinds (unusual effect,
 * stance, animated avatar, taunt) as loadout slots. One look for the whole
 * site, the same whatever in-game preset is current. The item picker is a
 * dialog, loaded as a chunk of its own when a slot is first pressed.
 */
const LookPicker = dynamic(
	() => import("./look-picker").then((m) => m.LookPicker),
	{ ssr: false }
);

/** The dev preview's Wardrobe: nothing owned. */
const NO_WARDROBE_OWNED: ReadonlySet<string> = new Set<string>();

/**
 * The profile look as a plain view (no data fetching), so the dev preview
 * page can draw it from sample data.
 */
export function ProfileLookView({
	self,
	owned,
	equipped,
	pending = false,
	seasonProgress,
	onEquip,
	wardrobeOwned = NO_WARDROBE_OWNED,
	avatarSlot,
}: {
	self: FlairSelf;
	owned: ReadonlySet<string>;
	equipped: FlairLoadout;
	pending?: boolean;
	/** Progress toward the open season's items (from GET /api/flair/mine). */
	seasonProgress?: readonly FlairSeasonProgress[];
	onEquip: (kind: FlairKind, itemId: string | null) => void;
	/** The Wardrobe items the player owns: not locked in the picker. */
	wardrobeOwned?: ReadonlySet<string>;
	/** The Avatar slot (avatar-slot.tsx), first in the Avatar group. */
	avatarSlot?: ReactNode;
}) {
	const [picking, setPicking] = useState<LookSlot | null>(null);
	const pickerMounted = useOpenedOnce(picking !== null);
	// Grid items for the Site part's grid: a preview card, then one card per
	// group, styled like the in-game slot groups.
	return (
		<>
			<section
				aria-label="How other players see you on the site"
				className="scroll-mt-24 rounded-lg bg-tint p-3"
				id="look"
			>
				<GroupTitle title="Your look" />
				<FlairPreview loadout={equipped} self={self} />
			</section>
			{LOOK_GROUPS.map((group) => (
				<section className="rounded-lg bg-tint p-3" key={group.title}>
					<GroupTitle title={group.title} />
					<div className="flex flex-wrap gap-2">
						{group.title === "Avatar" ? avatarSlot : null}
						{group.slots.map((slot) => {
							const label = slotLabel(slot);
							if (slot.source === "wardrobe") {
								return (
									<SlotTile
										ariaLabel={`${label} (empty)`}
										key={slot.kind}
										label={label}
										onClick={() => setPicking(slot)}
										tip="Sold in the Shop."
									>
										<PlusIcon className="size-5 text-muted-foreground" />
									</SlotTile>
								);
							}
							const id = equipped[slot.kind];
							const item = id ? findFlairItem(id) : undefined;
							return (
								<SlotTile
									ariaLabel={
										item
											? `${label}: ${plainText(item.name)}`
											: `${label} (empty)`
									}
									key={slot.kind}
									label={label}
									onClick={() => setPicking(slot)}
									quality={item?.quality}
									tip={item?.blurb}
								>
									{item ? (
										<FlairPicture
											item={item}
											kind={slot.kind}
											owner={self.steamId}
										/>
									) : (
										<PlusIcon className="size-5 text-muted-foreground" />
									)}
								</SlotTile>
							);
						})}
					</div>
				</section>
			))}
			{pickerMounted ? (
				<LookPicker
					equipped={equipped}
					onClose={() => setPicking(null)}
					onEquip={onEquip}
					owned={owned}
					pending={pending}
					progress={seasonProgressMap(seasonProgress)}
					self={self}
					slot={picking}
					wardrobeOwned={wardrobeOwned}
				/>
			) : null}
		</>
	);
}

/** A group title like the in-game loadout's own. */
function GroupTitle({ title }: { title: string }) {
	return (
		<h3 className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wide">
			{title}
		</h3>
	);
}

/** Loadout: the signed-in player's profile look. */
export function ProfileLook() {
	const { data: me } = useMe();
	const { equip, mine } = useMyFlair();
	const wardrobeOwned = useWardrobeOwned();
	const profile = me?.profile;
	if (mine.isPending || !profile) {
		return <Skeleton className="h-48 w-full rounded-lg" />;
	}
	if (mine.isError) {
		return (
			<section className="rounded-lg bg-tint p-3 text-muted-foreground text-sm">
				Your look on the site could not be loaded. Try again in a moment.
			</section>
		);
	}
	return (
		<ProfileLookView
			avatarSlot={
				<AvatarSlot
					avatar={profile.avatar}
					name={profile.name}
					steamId={profile.steamId}
				/>
			}
			equipped={mine.data.equipped}
			onEquip={(kind, itemId) => equip.mutate({ itemId, kind })}
			owned={new Set(mine.data.owned)}
			pending={equip.isPending}
			seasonProgress={mine.data.seasonProgress}
			self={{
				avatar: profile.avatar,
				name: profile.name,
				nameColor: profile.nameColor,
				steamId: profile.steamId,
			}}
			wardrobeOwned={wardrobeOwned}
		/>
	);
}
