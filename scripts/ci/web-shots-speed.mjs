// The steps of web-shots.mjs that make the browser slower (its line and its
// processor), and the one that times a tap.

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

const TAP_PARTS = /^(.+?) -> (.+)$/;

/**
 * "<button> -> <css selector>": clicks the button and logs the time from the
 * click in the page until a frame shows the selector (30 s at most).
 */
export async function tap(page, name, pair) {
	const parts = TAP_PARTS.exec(pair);
	if (!parts) {
		throw new Error("tap: <button> -> <css selector>");
	}
	const [, button, result] = parts;
	await page.evaluate((selector) => {
		window.tapTime = new Promise((resolve) => {
			const onClick = () => {
				const from = performance.now();
				const look = () => {
					const box = document.querySelector(selector)?.getClientRects();
					const passed = performance.now() - from;
					if (box?.length || passed > 30_000) {
						resolve(box?.length ? Math.round(passed) : null);
					} else {
						requestAnimationFrame(look);
					}
				};
				requestAnimationFrame(look);
			};
			window.addEventListener("click", onClick, { capture: true, once: true });
		});
	}, result);
	await page.locator(button).first().click({ timeout: 10_000 });
	const passed = await page.evaluate(() => window.tapTime);
	if (passed === null) {
		throw new Error(`"${result}" did not show within 30 s`);
	}
	console.log(`${name}: "${result}" on screen ${passed} ms after the tap`);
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
