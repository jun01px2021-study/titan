// What a page downloads, for the second half of the Web speed workflow
// (web-speed-why.mjs): how much of each kind, the largest files, and when the
// picture of the largest paint was asked for and came in.

const MOST = 16;
const seconds = (value) => `${value.toFixed(1)} s`;
const kilobytes = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;
/** An address short enough for a table, without what follows a "?". */
const short = (url) => url.split("?")[0].slice(0, 130).replaceAll("|", "%7C");

/**
 * Follows every request of the page behind `cdp` (its Network domain is on).
 * The answer gives them so far, times in seconds since the first one.
 */
export function watchRequests(cdp) {
	const requests = new Map();
	let first;
	cdp.on("Network.requestWillBeSent", (event) => {
		const { request, requestId, timestamp, type } = event;
		first ??= timestamp;
		requests.set(requestId, {
			asked: timestamp - first,
			bytes: 0,
			priority: request.initialPriority,
			type: type ?? "Other",
			url: request.url,
		});
	});
	cdp.on("Network.responseReceived", ({ requestId, timestamp }) => {
		const request = requests.get(requestId);
		if (request) {
			request.answered = timestamp - first;
		}
	});
	cdp.on("Network.loadingFinished", (event) => {
		const request = requests.get(event.requestId);
		if (request) {
			request.bytes = event.encodedDataLength;
			request.done = event.timestamp - first;
		}
	});
	return () => [...requests.values()];
}

const row = ({ answered, asked, bytes, done, priority, type, url }) =>
	`| ${kilobytes(bytes)} | ${seconds(asked)} | ${answered === undefined ? "-" : seconds(answered)} | ${done === undefined ? "-" : seconds(done)} | ${type}, ${priority} | ${short(url)} |`;

/** The requests as Markdown lines; `largest` is the address of the largest paint. */
export function downloads(requests, largest) {
	const kinds = new Map();
	for (const { bytes, type } of requests) {
		const kind = kinds.get(type) ?? { bytes: 0, count: 0 };
		kind.bytes += bytes;
		kind.count += 1;
		kinds.set(type, kind);
	}
	const painted = requests.filter(({ url }) => largest && url === largest);
	const heaviest = requests
		.filter(({ url }) => !largest || url !== largest)
		.sort((a, b) => b.bytes - a.bytes)
		.slice(0, MOST);
	return [
		"",
		"| Kind | Requests | Downloaded |",
		"| --- | --- | --- |",
		...[...kinds]
			.sort(([, a], [, b]) => b.bytes - a.bytes)
			.map(
				([type, { bytes, count }]) =>
					`| ${type} | ${count} | ${kilobytes(bytes)} |`
			),
		"",
		"| Downloaded (the largest paint first) | Asked at | Answered at | In at | Kind | File |",
		"| --- | --- | --- | --- | --- | --- |",
		...painted.map(row),
		...heaviest.map(row),
	];
}
