// Page errors in web-shots.mjs. When React drops a part of the server's page
// and draws it again (error #418), the log also names the parts that went and
// where the new drawing differs from the server's.
const REDRAWN = /#418|[Hh]ydrat/;
const NEAR_MS = 400;

/** In the page, before its own code: when each element left, and from where. */
function noteRemoved() {
	const removed = [];
	window.shotRemoved = removed;
	const quiet = new Set(["link", "meta", "script", "style", "template"]);
	new MutationObserver((changes) => {
		for (const { removedNodes, target } of changes) {
			for (const node of removedNodes) {
				const shown = node.nodeType === 1 && !quiet.has(node.localName);
				if (shown && removed.length < 2000) {
					removed.push({ at: performance.now(), node, target });
				}
			}
		}
	}).observe(document, { childList: true, subtree: true });
}

/** In the page: the parts that left around now, against what is there now. */
async function compareRedrawn(near) {
	const now = performance.now();
	await new Promise((resolve) => setTimeout(resolve, near));
	const nameOf = (node) =>
		`${node.localName}#${node.id} "${(node.getAttribute("class") ?? "").slice(0, 90)}" [${node.textContent.trim().slice(0, 50)}]`;
	const partsOf = (node) =>
		[...node.children].filter(
			(child) => !["SCRIPT", "STYLE", "TEMPLATE"].includes(child.tagName)
		);
	const lines = [];
	// The first places where the two trees differ, from the outside in.
	const compare = (old, drawn, path) => {
		if (lines.length > 40) {
			return;
		}
		const before = partsOf(old);
		const after = partsOf(drawn);
		for (let i = 0; i < Math.max(before.length, after.length); i += 1) {
			const [a, b] = [before[i], after[i]];
			if (a && b && a.localName === b.localName) {
				compare(a, b, `${path} > ${a.localName}${a.id ? `#${a.id}` : ""}:${i}`);
			} else {
				lines.push(
					`${path}, part ${i}: server ${a ? nameOf(a) : "nothing"}, browser ${b ? nameOf(b) : "nothing"}`
				);
				return;
			}
		}
	};
	const gone = window.shotRemoved.filter(({ at }) => Math.abs(at - now) < near);
	for (const { at, node, target } of gone.slice(0, 15)) {
		lines.push(
			`${Math.round(at - now)} ms: ${nameOf(node)} from ${target.localName}#${target.id}`
		);
		const { body } = document;
		const drawn =
			node.localName === "body"
				? body
				: partsOf(target).find(
						(part) =>
							part.localName === node.localName &&
							part.id === node.id &&
							part.className === node.className
					);
		if (drawn) {
			compare(node, drawn, node.localName);
		}
	}
	return lines;
}

/** Logs every page error; for a redrawn part also what changed. */
export async function watchErrors(page, name) {
	await page.addInitScript(noteRemoved);
	page.on("pageerror", async (error) => {
		console.log(`${name}: page error ${error}`);
		if (REDRAWN.test(String(error))) {
			const parts = await page
				.evaluate(compareRedrawn, NEAR_MS)
				.catch((problem) => [String(problem).slice(0, 200)]);
			console.log([`${name}: drawn again`, ...parts].join("\n  "));
		}
	});
}
