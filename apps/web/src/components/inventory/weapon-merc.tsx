"use client";

// The player next to the weapon slots, in 3D (#1642): drag to turn. Drawn by
// the site's one stage (@hype/tf-stage), which loads once the card is near
// the screen, rests off it and holds still for reduced motion. Until the
// class is in, and for good on a weak phone or without 3D, its still stands
// there. Low performance mode keeps it too, with a button for the 3D one.

import type { WeaponClass } from "@hype/contracts/weapon-loadout";
import type { MercSpec } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { ShowIn3dButton } from "@/components/site/show-in-3d";
import { BACKDROP } from "@/components/tf2/merc-poster";
import type { MercStageState } from "@/components/tf2/merc-stage-view";
import { useCatalog } from "@/components/tf2/use-catalog";
import { useReached } from "@/components/worn-look/use-reached";
import { useStill3d } from "@/hooks/use-lite";

import { type MercWeapons, weaponMercSpec } from "./weapon-merc-spec";

const MercStageView = dynamic(
	() => import("@/components/tf2/merc-stage-view").then((m) => m.MercStageView),
	{ loading: () => null, ssr: false }
);

/** A device with this much memory or less (GB) keeps the still. */
const SMALL_MEMORY = 2;

/** A weak phone, or a visitor who asked to save data. */
function keepsStill(): boolean {
	const { connection, deviceMemory } = navigator as Navigator & {
		connection?: { saveData?: boolean };
		deviceMemory?: number;
	};
	return (
		connection?.saveData === true ||
		(deviceMemory !== undefined && deviceMemory <= SMALL_MEMORY)
	);
}

export function WeaponMerc({
	className,
	cls,
	holding,
	items,
	kept,
	kit,
	slot,
}: Omit<MercWeapons, "cls" | "items"> & {
	className?: string;
	cls: WeaponClass;
	/** The name of the weapon in their hands, for screen readers. */
	holding: string;
	/** What the class has equipped in TF2; undefined while it is asked for. */
	items: MercWeapons["items"] | undefined;
}) {
	const box = useRef<HTMLDivElement>(null);
	const reached = useReached(box);
	const { hold, offer, show } = useStill3d();
	const [asked, setAsked] = useState(false);
	const wanted = !hold && (asked || !keepsStill());
	const { catalog } = useCatalog(cls.id, reached && wanted);
	const key =
		catalog && items
			? JSON.stringify(
					weaponMercSpec(catalog, { cls: cls.id, items, kept, kit, slot })
				)
			: "";
	// The player before stays on the stage until the next one is known, so
	// the stage is not built again for every class.
	const [spec, setSpec] = useState<MercSpec | null>(null);
	useEffect(() => {
		if (key) {
			setSpec(JSON.parse(key) as MercSpec);
		}
	}, [key]);
	/** The class the stage shows now. */
	const [shown, setShown] = useState<string | null>(null);
	const onState = (state: MercStageState) => {
		if (state !== "loading") {
			setShown(state === "ready" && spec ? spec.cls : null);
		}
	};
	const ready = shown === cls.id;
	return (
		<div
			className={cn(
				"relative isolate overflow-hidden rounded-xl bg-brand",
				className
			)}
			data-merc={ready ? "ready" : "still"}
			ref={box}
			style={BACKDROP}
		>
			{ready ? null : (
				// biome-ignore lint/performance/noImgElement: a fixed cut-out from public/, already sized
				<img
					alt=""
					className="absolute inset-0 size-full object-contain p-3"
					decoding="async"
					height={400}
					src={`/art/classes/${cls.id}-red.webp`}
					width={320}
				/>
			)}
			{offer ? (
				<ShowIn3dButton
					onClick={() => {
						setAsked(true);
						show();
					}}
				/>
			) : null}
			{spec && wanted ? (
				<MercStageView
					className={cn(
						"absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing",
						ready || "opacity-0"
					)}
					label={`${cls.name} holding ${holding}`}
					onState={onState}
					spec={spec}
				/>
			) : null}
		</div>
	);
}
