// How the item viewer (#2037) looks at a figure of engine.ts: closer, further
// away, and back to how it first stood.

/** What the viewer of a figure can do with the view. */
export interface FigureView {
	/** Turns the figure back to its first angle. */
	reset: () => void;
	/** 1 is the view as it was framed; 2 is twice as large. */
	setZoom: (zoom: number) => void;
}

export function createFigureView(
	camera: { updateProjectionMatrix: () => void; zoom: number },
	turn: { redraw: () => void; reset: () => void }
): FigureView {
	/** The zoom the figure was framed with. */
	const framed = camera.zoom;
	return {
		reset: turn.reset,
		setZoom: (zoom) => {
			camera.zoom = framed * zoom;
			camera.updateProjectionMatrix();
			turn.redraw();
		},
	};
}
