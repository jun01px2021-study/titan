/**
 * A live read for the test player. The API does not know them, and one "sign
 * in first" (401) makes the page sign them out, so that becomes "not found".
 */
export async function readAsPlayer(route, name, pathname) {
	const live = await route.fetch().catch(() => null);
	if (!live) {
		await route.abort().catch(() => undefined);
		return;
	}
	if (live.status() !== 401) {
		// The page can close before the answer reaches it.
		await route.fulfill({ response: live }).catch(() => undefined);
		return;
	}
	await route.fulfill({
		json: { error: { code: "NOT_FOUND", message: "Not in the test data." } },
		status: 404,
	});
	console.log(`${name}: GET ${pathname} needs a real player, answered 404`);
}

/** The test answer of a path: its own, or the one of its group ("/api/x/*"). */
export function readFor(reads, pathname) {
	if (Object.hasOwn(reads, pathname)) {
		return reads[pathname];
	}
	const group = Object.keys(reads).find(
		(path) => path.endsWith("/*") && pathname.startsWith(path.slice(0, -1))
	);
	return group ? reads[group] : null;
}

/** The live page with the changes of the sets made in its HTML. */
export async function changePage(route, pages) {
	const response = await route.fetch().catch(() => null);
	if (!response) {
		await route.abort().catch(() => undefined);
		return;
	}
	let body = await response.text();
	for (const change of pages) {
		// biome-ignore lint/performance/noAwaitInLoops: each change works on the page the one before it left
		body = await change(body);
	}
	await route.fulfill({ body, response });
}

/** The JSON a write sent; null for a file. */
export function sentBy(request) {
	try {
		return request.postDataJSON();
	} catch {
		return null;
	}
}

/**
 * What the live site answers a read with; undefined when the page closed
 * meanwhile. Null is an answer: nobody is signed in (/api/core/viewer).
 */
export const liveJson = (route) =>
	route
		.fetch()
		.then((answer) => answer.json())
		.catch(() => undefined);
