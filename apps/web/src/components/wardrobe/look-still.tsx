"use client";

// A still of one of TF2's own effects, taunts or stances (#1888), drawn in
// this browser on the 3D figure: they come with TF2's item data, so no picture
// file has to be made for a new one. One hidden stage draws them all
// (portraits.ts), and only once their tile is on the screen. Low performance
// mode draws none, and a browser without 3D cannot: they show the look's file.
import { wardrobeKindOf } from "@hype/contracts/wardrobe-catalog";
import { effectGroupOf, unusualEffectId } from "@hype/contracts/wardrobe-tf2";
import type { MercSpec } from "@hype/tf-stage";
import { useEffect, useRef, useState } from "react";

import {
	PORTRAIT_HEIGHT,
	PORTRAIT_WIDTH,
	portraitOf,
} from "@/components/tf2/loadouts/portraits";
import { useCatalog } from "@/components/tf2/use-catalog";
import { useReached } from "@/components/worn-look/use-reached";
import { useLite } from "@/hooks/use-lite";
import type { TfClass } from "@/lib/class-avatar";

import { LookFile } from "./look-file";
import { LookWait } from "./look-wait";
import { useWardrobeCatalog } from "./use-wardrobe-catalog";
import {
	wardrobeArmed,
	wardrobeClasses,
	wardrobeMerc,
} from "./wardrobe-models";

/** The class asked for, else the Soldier, else the first that can do it. */
function modelFor(
	classes: readonly TfClass[],
	asked: string | undefined
): TfClass {
	return (
		classes.find((cls) => cls === asked) ??
		classes.find((cls) => cls === "soldier") ??
		classes[0] ??
		"soldier"
	);
}

/** The figure to draw; null while something it needs is on its way. */
function useStillSpec(
	id: string,
	asked: string | undefined,
	active: boolean
): MercSpec | null {
	const kind = wardrobeKindOf(id) ?? "stance";
	const effect = unusualEffectId(id);
	// Every class can wear an effect; the list says who can do the rest.
	const list = useWardrobeCatalog(active && effect === undefined);
	const read = effect !== undefined || !list.isPending;
	const classes = list.data?.items.find((item) => item.id === id)?.classes;
	const cls = modelFor(wardrobeClasses(classes), asked);
	const armed = wardrobeArmed({ id, kind }, cls);
	const { catalog, state } = useCatalog(cls, active && read && armed);
	if (!(active && read) || (armed && state === "loading")) {
		return null;
	}
	const spec = wardrobeMerc({ id, kind }, cls, "red", catalog);
	// A hat's effect is around the head: show that, not the boots.
	return spec && effect !== undefined && effectGroupOf(effect) === "hat"
		? { ...spec, view: "head" }
		: spec;
}

export function LookStill({ cls, id }: { cls?: string; id: string }) {
	const ref = useRef<HTMLSpanElement>(null);
	const lite = useLite();
	const reached = useReached(ref);
	const spec = useStillSpec(id, cls, reached && lite === false);
	const [shot, setShot] = useState<{ key: string; url: string | null } | null>(
		null
	);
	// Drawn again when the figure changes, not on every new object.
	const key = spec ? JSON.stringify(spec) : "";
	useEffect(() => {
		if (!key) {
			return;
		}
		let live = true;
		portraitOf(JSON.parse(key) as MercSpec).then((drawn) => {
			if (live) {
				setShot({ key, url: drawn });
			}
		});
		return () => {
			live = false;
		};
	}, [key]);
	const done = shot?.key === key ? shot : null;
	const url = done?.url;
	const undrawn = lite || done ? <LookFile id={id} /> : <LookWait id={id} />;
	return (
		<span className="block size-full select-none" ref={ref}>
			{url ? (
				// biome-ignore lint/performance/noImgElement: a still drawn in this browser, as a blob address
				<img
					alt=""
					className="size-full object-contain"
					decoding="async"
					height={PORTRAIT_HEIGHT}
					src={url}
					width={PORTRAIT_WIDTH}
				/>
			) : (
				undrawn
			)}
		</span>
	);
}
