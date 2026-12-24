// The canvas a worn Unusual plays on, over its still (unusual-art.tsx).

/**
 * A canvas that fills `box`, as sharp as the screen (at most twice). `show`
 * puts it there, `drop` takes it away.
 */
export function unusualCanvas(box: HTMLElement) {
	const canvas = document.createElement("canvas");
	const fit = () => {
		const ratio = Math.min(window.devicePixelRatio || 1, 2);
		canvas.width = Math.round(box.clientWidth * ratio);
		canvas.height = Math.round(box.clientHeight * ratio);
	};
	fit();
	const resized = new ResizeObserver(fit);
	return {
		canvas,
		drop: () => {
			resized.disconnect();
			canvas.remove();
		},
		show: () => {
			box.append(canvas);
			resized.observe(box);
		},
	};
}
