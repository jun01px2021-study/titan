"use client";

// A TF2 item in the item viewer (#2037): its class with the weapon in hand or
// the cosmetic on, or playing the taunt. The same merc as on the loadout page.

import { useEffect } from "react";

import { figureSpec, onHead, tauntSpec } from "@/components/tf2/figure-spec";
import { BACKDROP } from "@/components/tf2/merc-poster";
import { MercStageView } from "@/components/tf2/merc-stage-view";
import { useCatalog } from "@/components/tf2/use-catalog";
import { useTauntClip } from "@/components/tf2/use-taunt-clip";
import type { WornFigure } from "@/components/tf2/worn-figure";

import { useStageControl } from "./stage-control";

/** The viewer hears how loading goes from the stage itself. */
const heard = () => undefined;

function Merc({
	closeUp,
	label,
	spec,
}: {
	closeUp?: boolean;
	label: string;
	spec: Parameters<typeof MercStageView>[0]["spec"];
}) {
	return (
		<div
			className="relative isolate h-(--stage-h) overflow-hidden rounded-xl bg-brand"
			style={BACKDROP}
		>
			<MercStageView
				className="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing"
				closeUp={closeUp}
				label={label}
				onState={heard}
				spec={spec}
			/>
		</div>
	);
}

/** Tells the viewer that there is nothing to draw: it shows the picture. */
function useFailed(failed: boolean) {
	const control = useStageControl();
	useEffect(() => {
		if (failed) {
			control?.report("failed");
		}
	}, [control, failed]);
}

function WornItem({ figure, name }: { figure: WornFigure; name: string }) {
	const { catalog, state } = useCatalog(figure.cls);
	useFailed(state === "failed");
	return catalog ? (
		<Merc
			closeUp={onHead(catalog, figure)}
			label={`${name} in 3D`}
			spec={figureSpec(catalog, figure)}
		/>
	) : null;
}

function PlayedTaunt({ figure, name }: { figure: WornFigure; name: string }) {
	const { clip, loading } = useTauntClip(figure.cls, figure.pick.defindex);
	useFailed(!(clip || loading));
	return clip ? (
		<Merc label={`${name} in 3D`} spec={tauntSpec(figure, clip)} />
	) : null;
}

export function Tf2Stage(props: { figure: WornFigure; name: string }) {
	return props.figure.slot === "taunt" ? (
		<PlayedTaunt {...props} />
	) : (
		<WornItem {...props} />
	);
}
