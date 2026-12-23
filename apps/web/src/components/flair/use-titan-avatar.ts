"use client";

// The titan 3D avatar being picked (avatar-picker.tsx): which look a class
// has, and its picture. A class the player has worn on a Titan server stands
// in what they last wore there; the others stand as the class comes.

import type { AvatarClass } from "@hype/contracts/avatar-choice";
import type { WornClassLook, WornLooks } from "@hype/contracts/worn-look";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { useCatalog } from "@/components/tf2/use-catalog";
import { wornSpec } from "@/components/worn-look/worn-spec";
import { api } from "@/lib/api-client";
import { drawBust } from "./avatar-still";

const DEFAULT_CLASS: AvatarClass = "soldier";

/** Shared with the profile's "Worn in game" card and the podium. */
const wornKey = (steamId: string) => ["worn-look", steamId] as const;

/** A class as it comes, for one the player has not worn on Titan yet. */
const stockLook = (tfClass: AvatarClass): WornClassLook => ({
	class: tfClass,
	items: [],
	seenAt: "",
	team: "red",
});

export interface TitanAvatar {
	/** The see-through picture; null while it is drawn and when it failed. */
	bust: string | null;
	failed: boolean;
	team: "red" | "blu";
	tfClass: AvatarClass;
	/** In what the player wears in game, not the stock look. */
	worn: boolean;
}

/**
 * The see-through picture of a look: drawn when the look changes. It is a
 * still of the head and shoulders, so of the Wardrobe only a worn unusual
 * effect goes on; a stance or a taunt would turn the face away.
 */
function useBust(look: WornClassLook | null, unusual: string | undefined) {
	const { catalog, state } = useCatalog(
		look?.class ?? DEFAULT_CLASS,
		look !== null
	);
	const spec = useMemo(
		() => (catalog && look ? wornSpec(catalog, look, { unusual }) : null),
		[catalog, look, unusual]
	);
	const [drawn, setDrawn] = useState<{
		look: WornClassLook;
		url: string | null;
	} | null>(null);
	useEffect(() => {
		if (!(spec && look)) {
			return;
		}
		let live = true;
		let url: string | null = null;
		drawBust(spec)
			.catch(() => null)
			.then((bust) => {
				if (live) {
					url = bust;
					setDrawn({ look, url });
				} else if (bust) {
					URL.revokeObjectURL(bust);
				}
			});
		return () => {
			live = false;
			if (url) {
				URL.revokeObjectURL(url);
			}
		};
	}, [spec, look]);
	const mine = drawn && drawn.look === look ? drawn : null;
	return {
		bust: mine?.url ?? null,
		failed: state === "failed" || (mine !== null && mine.url === null),
	};
}

/**
 * `wanted` is the class to show; none takes the one the player wore last.
 * Nothing is loaded or drawn until the picker is `open`.
 */
export function useTitanAvatar({
	open,
	steamId,
	wanted,
}: {
	open: boolean;
	steamId: string;
	wanted: AvatarClass | null;
}): TitanAvatar {
	const looks = useQuery({
		enabled: open,
		queryFn: () => api.get<WornLooks>(`/api/worn-look/players/${steamId}`),
		queryKey: wornKey(steamId),
		retry: 1,
		staleTime: 5 * 60_000,
	});
	const worn = looks.data?.looks;
	const tfClass = wanted ?? worn?.[0]?.class ?? DEFAULT_CLASS;
	const wornLook = worn?.find((one) => one.class === tfClass) ?? null;
	const settled = open && !looks.isPending;
	const look = useMemo(
		() => (settled ? (wornLook ?? stockLook(tfClass)) : null),
		[settled, tfClass, wornLook]
	);
	return {
		...useBust(look, looks.data?.wardrobe?.unusual),
		team: look?.team ?? "red",
		tfClass,
		worn: wornLook !== null,
	};
}
