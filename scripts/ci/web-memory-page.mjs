// What the Web memory check (web-memory.mjs) runs inside a page.

/** Before the page's own code: counts frames asked for and WebGL contexts. */
export function countWork() {
	const seen = { frames: 0, gl: [] };
	window.__work = seen;
	const ask = window.requestAnimationFrame.bind(window);
	window.requestAnimationFrame = (call) => {
		seen.frames += 1;
		return ask(call);
	};
	const open = HTMLCanvasElement.prototype.getContext;
	HTMLCanvasElement.prototype.getContext = function getContext(kind, ...rest) {
		const context = open.call(this, kind, ...rest);
		if (context && String(kind).startsWith("webgl")) {
			const known = seen.gl.some((ref) => ref.deref() === context);
			if (!known) {
				seen.gl.push(new WeakRef(context));
			}
		}
		return context;
	};
}

/** What the page holds now: pictures, canvases, animations, videos. */
export function lookAtPage() {
	const MB = 1_048_576;
	const near = (node) => {
		const box = node.getBoundingClientRect();
		return (
			box.width > 0 &&
			box.bottom > 0 &&
			box.top < window.innerHeight &&
			box.right > 0 &&
			box.left < window.innerWidth
		);
	};
	const nameOf = (node) =>
		`${node.tagName.toLowerCase()}.${String(node.getAttribute("class") ?? "")
			.split(" ")
			.slice(0, 3)
			.join(".")}`;
	const pictures = new Map();
	for (const image of document.images) {
		const { naturalHeight: h, naturalWidth: w } = image;
		if (w > 0) {
			const box = image.getBoundingClientRect();
			const had = pictures.get(image.currentSrc);
			const shown = Math.max(box.width * box.height, had?.shown ?? 0);
			pictures.set(image.currentSrc, { h, shown, size: w * h * 4, w });
		}
	}
	const sizes = [...pictures].map(([src, one]) => ({ src, ...one }));
	const canvases = [...document.querySelectorAll("canvas")];
	const running = document
		.getAnimations()
		.filter((one) => one.playState === "running");
	const targets = new Map();
	let unseen = 0;
	for (const one of running) {
		const target = one.effect?.target;
		if (target) {
			const seen = near(target);
			unseen += seen ? 0 : 1;
			const name = `${one.animationName ?? "transition"}${seen ? "" : " (off screen)"}`;
			targets.set(name, (targets.get(name) ?? 0) + 1);
		}
	}
	const most = (map) => [...map].sort((a, b) => b[1] - a[1]).slice(0, 8);
	const kinds = new Map();
	for (const node of document.querySelectorAll("main *")) {
		if (node.childElementCount > 40) {
			kinds.set(nameOf(node), node.childElementCount);
		}
	}
	return {
		animations: running.length,
		animationsBy: most(targets),
		canvasMb:
			canvases.reduce((sum, one) => sum + one.width * one.height * 4, 0) / MB,
		canvases: canvases.length,
		contexts: window.__work.gl.filter((ref) => {
			const context = ref.deref();
			return context && !context.isContextLost();
		}).length,
		elements: document.querySelectorAll("*").length,
		hidden: document.hidden,
		lite: document.documentElement.hasAttribute("data-lite"),
		longLists: most(kinds),
		pictureMb: sizes.reduce((sum, one) => sum + one.size, 0) / MB,
		pictures: sizes.length,
		// Decoded far larger than shown: the ones to serve smaller.
		tooLarge: sizes
			.filter((one) => one.size > 4 * MB || one.size > one.shown * 4 * 6)
			.sort((a, b) => b.size - a.size)
			.slice(0, 6)
			.map(
				(one) =>
					`${new URL(one.src, location.href).pathname.slice(-60)} ${one.w}x${one.h} in ${Math.round(Math.sqrt(one.shown))}px`
			),
		unseen,
		videos: [...document.querySelectorAll("video")].filter((one) => !one.paused)
			.length,
	};
}
