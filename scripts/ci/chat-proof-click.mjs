// A click on the site that does nothing (chat-proof-windows.mjs): what the page
// saw of it, so that the log tells a fault of the site from one of the proof.

/** Notes the page's own clicks, requests and errors, from now on. */
const WATCH = `(() => {
	const seen = [];
	window.proofSeen = seen;
	for (const name of ["mousedown", "mouseup", "click"]) {
		window.addEventListener(name, (event) => {
			const one = { name, on: event.target.closest?.("a")?.pathname ?? event.target.nodeName };
			seen.push(one);
			setTimeout(() => { one.taken = event.defaultPrevented; });
		}, { capture: true });
	}
	window.addEventListener("error", ({ message }) => seen.push({ message, name: "error" }));
	window.addEventListener("unhandledrejection", ({ reason }) =>
		seen.push({ message: String(reason?.message ?? reason), name: "rejected" }));
	const real = window.fetch;
	window.fetch = async (input, init) => {
		const { pathname } = new URL(input.url ?? input, location.href);
		const one = { name: "fetch", path: pathname, status: "no answer" };
		seen.push(one);
		try {
			const response = await real(input, init);
			one.status = response.status;
			return response;
		} catch (error) {
			one.status = error.name;
			throw error;
		}
	};
})()`;

/**
 * Runs a click that throws when nothing came of it. Then the log says what the
 * page saw, a second click lets the proof go on, and the error comes back for
 * after the rest: a lost click is still a fault.
 */
export async function lostClick(tab, click) {
	await tab.evaluate(WATCH);
	try {
		await click();
		return null;
	} catch (error) {
		const seen = await tab.evaluate(
			"JSON.stringify([document.visibilityState, ...window.proofSeen])"
		);
		console.log(`The page saw: ${seen}`);
		await click();
		console.log("The second click worked.");
		return error;
	}
}
