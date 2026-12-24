"use client";

// The titan 3D avatar being picked (avatar-picker.tsx) or tried on in the
// window of a pose (items/preview/pose-try-on.tsx): which look a class has,
// and its picture. A class the player has worn on a Titan server stands in
// what they last wore there; the others stand as the class comes.

import type { AvatarClass } from "@hype/contracts/avatar-choice";
import type { AvatarTeam, TitanLook } from "@hype/contracts/avatar-look";
import {
	cleanWardrobe,
	type WardrobeLoadout,
	wornPose,
	wornPoses,
} from "@hype/contracts/wardrobe-catalog";
import type { WornClassLook } from "@hype/contracts/worn-look";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { useCatalog } from "@/components/tf2/use-catalog";
import { type DrawnAvatar, drawAvatar } from "./avatar-still";
import { lookOf, wornLooksQuery } from "./titan-avatar";

export interface TitanAvatar {
	/** What the figure does in the picture (`wornPose`). */
	act: string;
	/** The pictures to save; null while they are drawn and when that failed. */
	drawn: DrawnAvatar | null;
	failed: boolean;
	/** The same pictures, to show in this browser. */
	look: TitanLook | null;
	team: AvatarTeam;
	tfClass: AvatarClass;
	/** In what the player wears in game, not the stock look. */
	worn: boolean;
}

interface Shot {
	drawn: DrawnAvatar | null;
	look: WornClassLook;
	poses: WardrobeLoadout;
	shown: TitanLook | null;
}

/** Addresses this browser can show the pictures by; the caller revokes them. */
const shownAs = ({ motion, still }: DrawnAvatar, team: AvatarTeam) =>
	({
		cut: URL.createObjectURL(still),
		motion: motion
			? {
					frames: motion.frames,
					ms: motion.ms,
					sheet: URL.createObjectURL(motion.sheet),
				}
			: undefined,
		team,
	}) satisfies TitanLook;

/** The pictures of a look in a pose: drawn when one of them changes. */
function useDrawn(look: WornClassLook | null, poses: WardrobeLoadout | null) {
	const { catalog, state } = useCatalog(
		look?.class ?? "soldier",
		look !== null
	);
	const [shot, setShot] = useState<Shot | null>(null);
	useEffect(() => {
		if (!(catalog && look && poses)) {
			return;
		}
		let live = true;
		let shown: ReturnType<typeof shownAs> | null = null;
		drawAvatar(catalog, look, poses)
			.catch(() => null)
			.then((drawn) => {
				if (live) {
					shown = drawn && shownAs(drawn, look.team);
					setShot({ drawn, look, poses, shown });
				}
			});
		return () => {
			live = false;
			if (shown) {
				URL.revokeObjectURL(shown.cut);
				if (shown.motion) {
					URL.revokeObjectURL(shown.motion.sheet);
				}
			}
		};
	}, [catalog, look, poses]);
	const mine = shot && shot.look === look && shot.poses === poses ? shot : null;
	return {
		drawn: mine?.drawn ?? null,
		failed: state === "failed" || (mine !== null && mine.drawn === null),
		look: mine?.shown ?? null,
	};
}

/**
 * `wanted` is the class to show; none takes the one the player wore last.
 * `wardrobe` is what the figure wears on the site: only the pose counts, and
 * nothing is drawn until it is known. Nothing is loaded either until `open`.
 */
export function useTitanAvatar({
	open,
	steamId,
	wanted,
	wardrobe,
}: {
	open: boolean;
	steamId: string;
	wanted: AvatarClass | null;
	wardrobe: WardrobeLoadout | undefined;
}): TitanAvatar {
	const looks = useQuery({ ...wornLooksQuery(steamId), enabled: open });
	const { look, worn } = useMemo(
		() => lookOf(looks.data?.looks, wanted),
		[looks.data, wanted]
	);
	// The same pose read again is no reason to draw again.
	const pose = wardrobe ? JSON.stringify(wornPoses(wardrobe)) : null;
	const poses = useMemo(
		() => (pose === null ? null : cleanWardrobe(JSON.parse(pose))),
		[pose]
	);
	return {
		...useDrawn(open && !looks.isPending ? look : null, poses),
		act: wornPose(poses ?? {}),
		team: look.team,
		tfClass: look.class,
		worn,
	};
}
