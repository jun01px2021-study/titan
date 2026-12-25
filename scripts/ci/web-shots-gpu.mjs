// The option "gpu" and the step "frames:<ms>" of the Web shots workflow: how a
// page draws where there is a graphics card. The usual machine has none, so a
// 3D scene draws a few frames a second there and says nothing about a player's.

/** How the browser starts. With "gpu" it is the whole Chromium on a Mac. */
export const browserFor = (options) => ({
	args: [
		...(options.has("no-webgl") ? ["--disable-3d-apis"] : []),
		...(options.has("gpu")
			? ["--use-angle=metal", "--ignore-gpu-blocklist"]
			: []),
	],
	...(options.has("gpu") ? { channel: "chromium" } : {}),
});

/** In the page: the time between frames, and the name of the graphics card. */
function timeFrames(ms) {
	const gl = document.createElement("canvas").getContext("webgl");
	const card = gl?.getExtension("WEBGL_debug_renderer_info");
	const name = card ? gl.getParameter(card.UNMASKED_RENDERER_WEBGL) : "none";
	// The page's own clock may be a test player's; this one is the screen's.
	const now = () => Number(document.timeline.currentTime);
	const from = now();
	return new Promise((resolve) => {
		const gaps = [];
		let last = from;
		const step = () => {
			const at = now();
			gaps.push(at - last);
			last = at;
			if (at - from >= ms) {
				resolve({ gaps: gaps.slice(1), name });
			} else {
				requestAnimationFrame(step);
			}
		};
		requestAnimationFrame(step);
	});
}

/** Logs the frames a second and the longest waits, with nothing touched. */
export async function frames(page, name, ms) {
	const { gaps, name: card } = await page.evaluate(timeFrames, Number(ms));
	const sorted = [...gaps].sort((a, b) => a - b);
	const total = gaps.reduce((sum, gap) => sum + gap, 0);
	const at = (part) =>
		Math.round(
			sorted[Math.min(gaps.length - 1, Math.floor(gaps.length * part))] ?? 0
		);
	const slow = gaps.filter((gap) => gap > 50).length;
	console.log(
		`${name}: ${Math.round((gaps.length / total) * 10_000) / 10} frames a second for ${Math.round(total / 1000)} s on ${card}; between two frames ${at(0.5)} ms mostly, ${at(0.95)} ms at the 95th percentile, ${at(1)} ms at most, ${slow} of ${gaps.length} over 50 ms`
	);
}
