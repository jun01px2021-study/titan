// What web-shots.mjs does in the browser's window: the mouse over an element
// (`hover:`) and the shot of the window (`shot:`). With the option `fill` one
// element lies over the whole window in that shot, so a board that is small
// on its page (the HUD builder's) comes out at the 1920x1080 of a game shot.

/** The mouse rests on it in the middle of the screen, which opens its card. */
export async function hover(page, _name, target) {
	const node = page.locator(target).first();
	await node.evaluate((at) =>
		at.scrollIntoView({ behavior: "instant", block: "center" })
	);
	await node.hover({ timeout: 10_000 });
}

/**
 * In the page: takes the boxes around the element out of the way and lays it
 * over the window. Returns every style it changed, as it was.
 */
function layOverWindow(node) {
	const before = [];
	const set = (at, rules) => {
		before.push([at, at.getAttribute("style")]);
		for (const [name, value] of Object.entries(rules)) {
			at.style.setProperty(name, value, "important");
		}
	};
	// Each of these makes a box around the element hold, cut or cover it.
	const loose = {
		"backdrop-filter": "none",
		contain: "none",
		"container-type": "normal",
		"content-visibility": "visible",
		filter: "none",
		isolation: "auto",
		mask: "none",
		opacity: "1",
		overflow: "visible",
		perspective: "none",
		position: "static",
		scale: "none",
		transform: "none",
		translate: "none",
		"will-change": "auto",
		"z-index": "auto",
	};
	let around = node.parentElement;
	while (around && around !== document.body) {
		set(around, loose);
		around = around.parentElement;
	}
	set(node, {
		"aspect-ratio": "auto",
		"border-radius": "0",
		height: "100vh",
		inset: "0",
		margin: "0",
		"max-height": "none",
		"max-width": "none",
		position: "fixed",
		width: "100vw",
		"z-index": "2147483647",
	});
	return before;
}

/** In the page: gives every changed element its own style back. */
function putBack(before) {
	for (const [at, style] of before) {
		if (style === null) {
			at.removeAttribute("style");
		} else {
			at.setAttribute("style", style);
		}
	}
}

/** Shoots the window, with the element of `filled` (a selector, or "") over all of it. */
export async function windowShot(page, path, filled) {
	if (!filled) {
		await page.screenshot({ path });
		return;
	}
	const node = page.locator(filled).first();
	const before = await node.evaluateHandle(layOverWindow, undefined, {
		timeout: 10_000,
	});
	try {
		await page.waitForTimeout(500);
		const box = await node.boundingBox();
		const { height, width } = page.viewportSize();
		if (
			box?.x !== 0 ||
			box.y !== 0 ||
			box.width !== width ||
			box.height !== height
		) {
			throw new Error(`it does not fill the window: ${JSON.stringify(box)}`);
		}
		await page.screenshot({ path });
	} finally {
		await before.evaluate(putBack);
		await before.dispose();
	}
}
