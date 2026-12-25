// Why the browser worked out styles again: part of the Web speed workflow
// (web-speed-why.mjs). For each of the longest style passes, the elements the
// browser had marked before it, with the browser's own reason and the class,
// attribute or state that changed. A mark high up on the page (its outermost
// parts are named first) styles everything inside it once more.

/**
 * The browser says why it marks an element only when asked for this. It is slow
 * then, so the times here only compare with each other.
 */
export const RESTYLE_CATEGORY =
	"disabled-by-default-devtools.timeline.invalidationTracking";

const MARKS = new Set([
	"ScheduleStyleInvalidationTracking",
	"StyleInvalidatorInvalidationTracking",
	"StyleRecalcInvalidationTracking",
]);
const OUTER = /^(?:#document|HTML|HEAD|BODY|MAIN)\b/i;
const MOST_PASSES = 10;
const MOST_MARKS = 12;

const cell = (value, most) =>
	String(value)
		.replaceAll(/\s+/g, " ")
		.replaceAll("|", "\\|")
		.replaceAll("`", "'")
		.slice(0, most);

/** One mark in words: what changed, and why that counts. */
function reasonOf(data) {
	const changed = [
		["class", data.changedClass],
		["attribute", data.changedAttribute],
		["id", data.changedId],
		["state", data.changedPseudo],
	]
		.filter(([, value]) => value)
		.map(([kind, value]) => `${kind} ${value} changed`);
	return [
		...changed,
		data.reason,
		data.extraData,
		data.subtree ? "with all inside it" : "",
	]
		.filter(Boolean)
		.join(", ");
}

/**
 * The longest style passes of `page` (the timed events of the page's thread),
 * each with the marks of `events` made since the pass before it.
 */
export function restyles(events, page) {
	if (page.length === 0) {
		return [];
	}
	const [{ pid, tid }] = page;
	const marks = events
		.filter((event) => MARKS.has(event.name))
		.filter((event) => event.pid === pid && event.tid === tid)
		.sort((a, b) => a.ts - b.ts);
	const start = page.reduce(
		(first, { ts }) => Math.min(first, ts),
		Number.POSITIVE_INFINITY
	);
	let since = 0;
	return page
		.filter(({ name }) => name === "UpdateLayoutTree")
		.sort((a, b) => a.ts - b.ts)
		.map(({ args = {}, dur = 0, ts }) => {
			const until = ts + dur;
			const first = since;
			since = until;
			return {
				at: (ts - start) / 1_000_000,
				count: args.elementCount ?? 0,
				first,
				ms: dur / 1000,
				until,
			};
		})
		.sort((a, b) => b.ms - a.ms)
		.slice(0, MOST_PASSES)
		.map(({ first, until, ...pass }) => {
			const groups = new Map();
			for (const { args = {}, ts } of marks) {
				if (ts <= first || ts > until || !args.data) {
					continue;
				}
				const { data } = args;
				const element = data.nodeName ?? "(unknown)";
				const reason = reasonOf(data);
				const key = `${element}\n${reason}`;
				const group = groups.get(key) ?? {
					element,
					outer: OUTER.test(element) ? 1 : 0,
					reason,
					subtree: data.subtree ? 1 : 0,
					times: 0,
				};
				group.times += 1;
				groups.set(key, group);
			}
			return {
				...pass,
				marks: [...groups.values()].sort(
					(a, b) =>
						b.outer - a.outer || b.subtree - a.subtree || b.times - a.times
				),
			};
		});
}

/** The same as Markdown lines. */
export function restyleLines(events, page) {
	return [
		"",
		"| Longest style passes | Elements | Marked before it | Why | Times |",
		"| --- | --- | --- | --- | --- |",
		...restyles(events, page).flatMap(({ at, count, marks, ms }) => [
			`| ${at.toFixed(1)} s, ${ms.toFixed(0)} ms | ${count} | ${marks.length} kinds of mark | | |`,
			...marks
				.slice(0, MOST_MARKS)
				.map(
					({ element, reason, times }) =>
						`| | | ${cell(element, 130)} | ${cell(reason, 160)} | ${times} |`
				),
		]),
	];
}
