"use client";

// The item viewer's hand on the 3D figure inside it (#2037). The figures are
// the site's own (MercStageView, WornLook3D), as every other place has them;
// inside the viewer they find this control and hand it their zoom and their
// way back to the first view, and tell it how loading goes. Anywhere else
// there is no control and nothing changes for them.
import { createContext, useContext, useEffect } from "react";

/** What a drawn figure lets the viewer do. */
export interface StageHandle {
	/** Turns the figure back to how it first stood. */
	reset: () => void;
	/** 1 is the whole figure; 2 is twice as large. */
	setZoom: (zoom: number) => void;
}

export type StageState = "loading" | "ready" | "failed";

export interface StageControl {
	/** A figure is drawn; the returned function takes it away again. */
	attach: (stage: StageHandle) => () => void;
	report: (state: StageState) => void;
	reset: () => void;
	state: () => StageState;
	/** Hears every change of the state and the zoom. */
	subscribe: (listener: () => void) => () => void;
	zoom: () => number;
	zoomBy: (factor: number) => void;
}

export const MIN_ZOOM = 0.7;
export const MAX_ZOOM = 6;

export function createStageControl(): StageControl {
	const stages = new Set<StageHandle>();
	const listeners = new Set<() => void>();
	let state: StageState = "loading";
	let zoom = 1;
	const changed = () => {
		for (const listener of listeners) {
			listener();
		}
	};
	const setZoom = (next: number) => {
		const within = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
		if (within === zoom) {
			return;
		}
		zoom = within;
		for (const stage of stages) {
			stage.setZoom(zoom);
		}
		changed();
	};
	return {
		attach: (stage) => {
			stages.add(stage);
			// The next figure (another class, another stand) keeps the zoom.
			if (zoom !== 1) {
				stage.setZoom(zoom);
			}
			return () => {
				stages.delete(stage);
			};
		},
		report: (next) => {
			// A figure that swaps for another one stays on show meanwhile.
			if (next === state || (next === "loading" && state === "ready")) {
				return;
			}
			state = next;
			changed();
		},
		reset: () => {
			setZoom(1);
			for (const stage of stages) {
				stage.reset();
			}
		},
		state: () => state,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		zoom: () => zoom,
		zoomBy: (factor) => setZoom(zoom * factor),
	};
}

export const StageControlContext = createContext<StageControl | null>(null);

/** The viewer's control, null for a figure anywhere else. */
export const useStageControl = (): StageControl | null =>
	useContext(StageControlContext);

/** Tells the viewer that there is nothing to draw: it shows the picture. */
export function useStageFailed(failed: boolean): void {
	const control = useStageControl();
	useEffect(() => {
		if (failed) {
			control?.report("failed");
		}
	}, [control, failed]);
}
