// Why a page is slow: the second half of the Web speed workflow
// (web-speed.mjs, `SPEED_WHY=1`). One more load of each page, watched by the
// browser's own profiler. Says what the long tasks were spent on (scripts,
// styles, layout, paint), which functions took the most time and where they
// are in the built files, and what moved when the layout shifted.

const CATEGORIES = [
	"devtools.timeline",
	"disabled-by-default-devtools.timeline",
];
/** A task of the page longer than this blocks it, in microseconds. */
const LONG_TASK = 50_000;
/** Microseconds between two looks of the profiler. */
const LOOK_EVERY = 1000;
const MOST = 12;

/** The largest entries of a map of milliseconds, as table rows. */
const largest = (times, most = MOST) =>
	[...times]
		.sort((a, b) => b[1] - a[1])
		.slice(0, most)
		.map(([name, ms]) => `| ${name} | ${ms.toFixed(0)} ms |`);

const add = (times, name, ms) => times.set(name, (times.get(name) ?? 0) + ms);

/** The timed events of the page's own thread: the busiest of the main ones. */
function pageEvents(events) {
	const threads = new Map();
	for (const event of events) {
		if (event.name === "thread_name" && event.args.name === "CrRendererMain") {
			threads.set(`${event.pid}:${event.tid}`, []);
		}
	}
	for (const event of events) {
		if (event.ph === "X") {
			threads.get(`${event.pid}:${event.tid}`)?.push(event);
		}
	}
	const busy = (list) => list.reduce((sum, { dur = 0 }) => sum + dur, 0);
	return [...threads.values()].sort((a, b) => busy(b) - busy(a))[0] ?? [];
}

/** What the long tasks were spent on, each event without the ones inside it. */
export function blockedBy(events) {
	const times = new Map();
	const open = [];
	const close = (until) => {
		while (open.length > 0 && open.at(-1).end <= until) {
			const { inner, long, name, dur } = open.pop();
			if (long) {
				add(times, name, (dur - inner) / 1000);
			}
		}
	};
	const sorted = pageEvents(events).sort(
		(a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0)
	);
	for (const { dur = 0, name, ts } of sorted) {
		close(ts);
		const around = open.at(-1);
		if (around) {
			around.inner += dur;
		}
		open.push({
			dur,
			end: ts + dur,
			inner: 0,
			long: around ? around.long : dur > LONG_TASK,
			name,
		});
	}
	close(Number.POSITIVE_INFINITY);
	return times;
}

/** Time per function, without the functions it called. */
export function functionTimes({ nodes, samples = [], timeDeltas = [] }) {
	const names = new Map(
		nodes.map(({ callFrame, id }) => {
			const { columnNumber, functionName, lineNumber, url } = callFrame;
			const file = url.split("/").at(-1);
			const place = file
				? ` ${file}:${lineNumber + 1}:${columnNumber + 1}`
				: "";
			return [id, `\`${functionName || "(no name)"}${place}\``];
		})
	);
	const times = new Map();
	for (const [i, id] of samples.entries()) {
		const name = names.get(id);
		if (name && !name.startsWith("`(idle)") && !name.startsWith("`(program)")) {
			add(times, name, (timeDeltas[i] ?? 0) / 1000);
		}
	}
	return times;
}

/** In the page, before its own code: each layout shift and what it moved. */
export function recordShifts() {
	const shifts = [];
	window.__shifts = shifts;
	const nameOf = (node) => {
		const el = node?.nodeType === 1 ? node : node?.parentElement;
		if (!el) {
			return "(gone)";
		}
		const classes = String(el.getAttribute("class") ?? "").slice(0, 60);
		return `${el.tagName.toLowerCase()} ${classes}`.trim();
	};
	new PerformanceObserver((list) => {
		for (const entry of list.getEntries()) {
			shifts.push({
				at: entry.startTime,
				moved: (entry.sources ?? []).slice(0, 3).map((source) => {
					const { currentRect: now, previousRect: before } = source;
					return `${nameOf(source.node)} (top ${before.y.toFixed(0)} to ${now.y.toFixed(0)}, height ${before.height.toFixed(0)} to ${now.height.toFixed(0)})`;
				}),
				value: entry.value,
			});
		}
	}).observe({ buffered: true, type: "layout-shift" });
}

/** Watches one load, which `visit` makes, and returns Markdown lines. */
export async function watchLoad({ browser, cdp, page, title, visit }) {
	await page.addInitScript(recordShifts);
	await cdp.send("Profiler.enable");
	await cdp.send("Profiler.setSamplingInterval", { interval: LOOK_EVERY });
	await browser.startTracing(page, { categories: CATEGORIES });
	await cdp.send("Profiler.start");
	await visit();
	const { profile } = await cdp.send("Profiler.stop");
	const trace = await browser.stopTracing();
	const shifts = await page.evaluate(() => window.__shifts);
	const { traceEvents } = JSON.parse(trace.toString());
	const moved = shifts
		.filter(({ value }) => value >= 0.005)
		.sort((a, b) => b.value - a.value)
		.slice(0, 6)
		.map(
			({ at, moved: what, value }) =>
				`| ${(at / 1000).toFixed(1)} s | ${value.toFixed(3)} | ${what.join("<br>").replaceAll("|", "\\|")} |`
		);
	return [
		"",
		`### ${title}`,
		"",
		"| In long tasks | Time |",
		"| --- | --- |",
		...largest(blockedBy(traceEvents)),
		"",
		"| Function | Time |",
		"| --- | --- |",
		...largest(functionTimes(profile), 20),
		"",
		"| Layout shift at | Size | Moved |",
		"| --- | --- | --- |",
		...moved,
	];
}
