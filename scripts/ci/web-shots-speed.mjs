// The steps of web-shots.mjs that make the browser slower: its line and its
// processor.

// One per page: a second session's speed would not replace the first one's.
const sessions = new WeakMap();
async function sessionOf(page) {
	const session =
		sessions.get(page) ?? (await page.context().newCDPSession(page));
	sessions.set(page, session);
	return session;
}

/** The processor this many times slower. */
export async function cpu(page, _name, times) {
	const session = await sessionOf(page);
	await session.send("Emulation.setCPUThrottlingRate", { rate: Number(times) });
}

/** The line this many KB a second; 0 is no line at all. */
export async function net(page, _name, speed) {
	const session = await sessionOf(page);
	const bytes = Number(speed) * 1024;
	await session.send("Network.emulateNetworkConditions", {
		downloadThroughput: bytes,
		latency: 0,
		offline: bytes === 0,
		uploadThroughput: bytes,
	});
}
