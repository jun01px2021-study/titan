"use client";

// The Secret Santa parcel as a real 3D present (#1261): the same paper, gold
// ribbon and bow as the CSS parcel (./parcel-3d.tsx), which stands in while
// three.js loads and stays when WebGL is missing. A parcel with a gift
// waiting gives a small shake now and then; on opening day it unwraps and
// the item that is coming out rises over it as its 3D model.

import type { SantaPaper, SantaParcelItem } from "@hype/contracts/secret-santa";
import { useMemo } from "react";

import { Gift3D } from "@/components/xmas/gift-3d/gift-3d";
import type { GiftFraming } from "@/components/xmas/gift-3d/gift-scene";
import { santaReward } from "@/components/xmas/gift-3d/reward-kind";
import type { GiftPhase } from "@/components/xmas/gift-3d/timeline";
import { SANTA_WRAPS } from "@/components/xmas/gift-3d/wraps";

import { Parcel3D, type ParcelPhase } from "./parcel-3d";

/** The CSS parcel's phases on the 3D present (a hop on landing stays still). */
const PHASES: Record<ParcelPhase, GiftPhase> = {
	landed: "idle",
	open: "open",
	shake: "shake",
	still: "idle",
	untie: "untie",
	waiting: "waiting",
};

export function SantaGift3D({
	paper,
	phase = "still",
	sealed = true,
	item = null,
	framing = "box",
	className,
	canvasClassName,
	onLive,
}: {
	paper: SantaPaper;
	phase?: ParcelPhase;
	/** Tied with the ribbon (false: wrapped paper, nothing in it yet). */
	sealed?: boolean;
	/** The item rising out of the open parcel. */
	item?: SantaParcelItem | null;
	framing?: GiftFraming;
	/** Size it with `[--p3-size:…]`, as the CSS parcel. */
	className?: string;
	canvasClassName?: string;
	onLive?: (live: boolean) => void;
}) {
	const reward = useMemo(() => (item ? santaReward(item) : null), [item]);
	return (
		<Gift3D
			bare={!sealed}
			canvasClassName={canvasClassName}
			className={className}
			fallback={<Parcel3D paper={paper} phase={phase} sealed={sealed} />}
			framing={framing}
			onLive={onLive}
			phase={PHASES[phase]}
			reward={reward}
			wrap={SANTA_WRAPS[paper]}
		/>
	);
}
