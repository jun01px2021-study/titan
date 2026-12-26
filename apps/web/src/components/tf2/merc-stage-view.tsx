"use client";

// The 3D merc in React: a canvas that @hype/tf-stage draws a TF2 class on.
// The stage (and three.js with it) loads only once this is on screen. The
// canvas stays empty until the merc is in, or without WebGL; `onState` says
// which, and a merc that cannot be drawn is logged once (model-failure.ts).

import {
	createMercStage,
	hasWebGL,
	type LightId,
	type MercFigure,
	type MercSpec,
	type MercStage,
} from "@hype/tf-stage";
import { useEffect, useRef } from "react";

import { useStageControl } from "@/components/items/inspect/stage-control";
import { playMercEffect } from "@/components/worn-look/merc-effect";
import { reportModelFailure } from "@/lib/model-failure";

export type MercStageState = "loading" | "ready" | "failed";

export function MercStageView({
	className,
	closeUp = false,
	grounded = false,
	label,
	light = "studio",
	onFigure,
	onState,
	spec,
}: {
	className?: string;
	/** Shows his face and chest in place of all of him. */
	closeUp?: boolean;
	/** His feet on the canvas's bottom edge (createMercStage's `grounded`),
	 * for a canvas that stands on something. Read when the canvas mounts. */
	grounded?: boolean;
	/** What the merc is, for screen readers. */
	label: string;
	/** The light he stands in; the loadout screen's by default. */
	light?: LightId;
	/** Who stands there, told just before "ready" (createMercStage). */
	onFigure?: (figure: MercFigure) => void;
	onState: (state: MercStageState) => void;
	/** The merc to show; changing it swaps the merc once the new one is in. */
	spec: MercSpec;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const stageRef = useRef<Promise<MercStage | null> | null>(null);
	// The newest listeners, without recreating the stage when they change.
	const report = useRef(onState);
	const reportFigure = useRef(onFigure);
	const grounding = useRef(grounded);
	/** The item viewer's zoom and reset; null anywhere else. */
	const control = useStageControl();
	useEffect(() => {
		report.current = onState;
		reportFigure.current = onFigure;
	}, [onFigure, onState]);
	// The merc is swapped when what it is changes, not on every new object.
	const specKey = JSON.stringify(spec);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) {
			return;
		}
		const tell = (state: MercStageState) => {
			report.current(state);
			control?.report(state);
		};
		if (!hasWebGL()) {
			tell("failed");
			return;
		}
		let live = true;
		/** All he was asked to wear and hold is on him. */
		let complete = true;
		let detach: (() => void) | undefined;
		const failed = (reason: unknown) => {
			reportModelFailure("loadout merc", reason);
			tell("failed");
		};
		const pending = createMercStage(canvas, {
			grounded: grounding.current,
			onFigure: (figure) => {
				if (live) {
					({ complete } = figure);
					reportFigure.current?.(figure);
				}
			},
			onState: (next, error) => {
				if (!live) {
					return;
				}
				if (next === "failed") {
					failed(`the merc's model did not load (${error})`);
				} else if (next === "ready" && control && !complete) {
					// The item viewer is about that one item: a merc without it
					// says nothing, so the viewer shows the item's picture.
					failed("the item's model did not load");
				} else {
					tell(next);
				}
			},
			playEffect: playMercEffect,
		}).catch((error: unknown) => {
			if (live) {
				failed(error);
			}
			return null;
		});
		stageRef.current = pending;
		pending.then((stage) => {
			if (live && stage) {
				detach = control?.attach(stage);
			}
		});
		return () => {
			live = false;
			detach?.();
			stageRef.current = null;
			pending.then((stage) => stage?.dispose());
		};
	}, [control]);

	useEffect(() => {
		const next = JSON.parse(specKey) as MercSpec;
		stageRef.current?.then((stage) => stage?.setMerc(next));
	}, [specKey]);

	useEffect(() => {
		stageRef.current?.then((stage) => stage?.setCloseUp(closeUp));
	}, [closeUp]);

	useEffect(() => {
		stageRef.current?.then((stage) => stage?.setLight(light));
	}, [light]);

	return (
		<canvas
			aria-label={`${label}. Drag to turn, click to jump.`}
			className={className}
			ref={canvasRef}
			role="img"
		/>
	);
}
