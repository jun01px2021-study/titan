// Page errors in web-shots.mjs. When React drops a part of the server's page
// and draws it again (error #418), the log also names the parts that went.
const REDRAWN = /#418|[Hh]ydrat/;
const NEAR_MS = 400;

/** In the page, before its own code: when each element left, and from where. */
function noteRemoved() {
	const removed = [];
	window.shotRemoved = removed;
	const nameOf = (node) =>
		`${node.localName}#${node.id} "${(node.getAttribute("class") ?? "").slice(0, 90)}" [${node.textContent.slice(0, 50)}]`;
	const quiet = new Set(["link", "script", "style", "template"]);
	new MutationObserver((changes) => {
		for (const { removedNodes, target } of changes) {
			for (const node of removedNodes) {
				const shown = node.nodeType === 1 && !quiet.has(node.localName);
				if (shown && removed.length < 2000) {
					removed.push({
						at: performance.now(),
						text: `${nameOf(node)} from ${nameOf(target)}`,
					});
				}
			}
		}
	}).observe(document, { childList: true, subtree: true });
}

/** Logs every page error; for a redrawn part also what left the page then. */
export async function watchErrors(page, name) {
	await page.addInitScript(noteRemoved);
	page.on("pageerror", async (error) => {
		console.log(`${name}: page error ${error}`);
		if (!REDRAWN.test(String(error))) {
			return;
		}
		const parts = await page
			.evaluate(async (near) => {
				const now = performance.now();
				await new Promise((resolve) => setTimeout(resolve, near));
				return window.shotRemoved
					.filter(({ at }) => Math.abs(at - now) < near)
					.map(({ at, text }) => `${Math.round(at - now)} ms: ${text}`);
			}, NEAR_MS)
			.catch(() => []);
		console.log([`${name}: drawn again`, ...parts.slice(0, 25)].join("\n  "));
	});
}
