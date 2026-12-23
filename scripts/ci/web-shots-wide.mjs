// The `wide` step of web-shots.mjs.
/** In the page: its real width, and every element no box around it clips. */
export function findWide() {
	const root = document.documentElement;
	const edge = root.clientWidth;
	const clipped = (node) => {
		let at = node;
		while (at && getComputedStyle(at).position !== "fixed") {
			at = at.parentElement;
			if (
				at &&
				at !== document.body &&
				at !== root &&
				getComputedStyle(at).overflowX !== "visible"
			) {
				return true;
			}
		}
		return false;
	};
	const found = [];
	for (const node of document.body.querySelectorAll("*")) {
		const box = node.getBoundingClientRect();
		const right = Math.max(box.right, box.left + node.scrollWidth);
		if (box.width > 0 && right > edge + 1 && !clipped(node)) {
			const names = node.getAttribute("class") ?? "";
			const { position } = getComputedStyle(node);
			found.push(
				`${node.localName}#${node.id} ${position} ${Math.round(box.left)}..${Math.round(right)} "${names.slice(0, 90)}"`
			);
		}
	}
	return {
		found: found.slice(0, 25),
		page: `${root.scrollWidth} wide on ${edge}, window ${window.innerWidth}, scale ${window.visualViewport?.scale}`,
	};
}
