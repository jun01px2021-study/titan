// The step "smooth:<selector>" of the Web shots workflow: how evenly the page
// draws while a list scrolls, as a player scrolls it.

/** How long the list goes down and up again. */
const SCROLL_MS = 6000;

/** In the page: scrolls the list the node is in, and times every frame. */
function scrollAndTime(node, ms) {
	let list = node;
	while (
		list &&
		!(
			list.scrollHeight > list.clientHeight + 1 &&
			["auto", "scroll"].includes(getComputedStyle(list).overflowY)
		)
	) {
		list = list.parentElement;
	}
	const box = list ?? document.scrollingElement;
	const from = box.scrollTop;
	const way = Math.min(
		box.scrollHeight - box.clientHeight - from,
		box.clientHeight * 3
	);
	return new Promise((resolve) => {
		const gaps = [];
		let first = 0;
		let last = 0;
		const step = (now) => {
			if (last) {
				gaps.push(now - last);
			}
			first ||= now;
			last = now;
			const part = (now - first) / ms;
			if (part >= 1) {
				box.scrollTop = from;
				resolve({ gaps, way });
				return;
			}
			box.scrollTop = from + way * (1 - Math.abs(1 - 2 * part));
			requestAnimationFrame(step);
		};
		requestAnimationFrame(step);
	});
}

/** Seconds the page's main thread worked so far, by kind of work. */
async function workOf(line) {
	const { metrics } = await line.send("Performance.getMetrics");
	return Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
}

/** Logs the frames a second and the longest waits between two frames, then
 * how much of that time the main thread worked. */
export async function smooth(page, name, target) {
	const line = await page.context().newCDPSession(page);
	await line.send("Performance.enable");
	const before = await workOf(line);
	const { gaps, way } = await page
		.locator(target)
		.first()
		.evaluate(scrollAndTime, SCROLL_MS, { timeout: 30_000 });
	const after = await workOf(line);
	await line.detach();
	const share = (kind) =>
		Math.round(
			((after[kind] - before[kind]) / (after.Timestamp - before.Timestamp)) *
				1000
		) / 10;
	const sorted = [...gaps].sort((a, b) => a - b);
	const total = gaps.reduce((sum, gap) => sum + gap, 0);
	const rate = Math.round((gaps.length / total) * 10_000) / 10;
	const at = (part) => Math.round(sorted[Math.floor(gaps.length * part)] ?? 0);
	const slow = gaps.filter((gap) => gap > 50).length;
	console.log(
		`${name}: "${target}" scrolled ${Math.round(way)} px at ${rate} frames a second; between two frames ${at(0.5)} ms mostly, ${at(0.95)} ms at the 95th percentile, ${at(1 - 1 / Math.max(gaps.length, 1))} ms at most, ${slow} of ${gaps.length} over 50 ms`
	);
	console.log(
		`${name}: the main thread was busy ${share("TaskDuration")}% of that time (scripts ${share("ScriptDuration")}%, styles ${share("RecalcStyleDuration")}%, layout ${share("LayoutDuration")}%)`
	);
}
