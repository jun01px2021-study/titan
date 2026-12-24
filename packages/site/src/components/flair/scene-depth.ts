// Lets the layers of a profile scene (#1835) follow the pointer. A phone has
// none: there they follow the scroll. It writes `--px` and `--py`, from -1 to
// 1, which flair-theme-own.css turns into a shift for each layer.

/** Pixels of scroll from one end of the movement to the other. */
const SCROLL = 1400;
/** How fast the scene catches up, a second. */
const EASE = 5;
/** Closer than this it has arrived, and nothing runs. */
const DONE = 0.002;

const clamp = (value: number): number => Math.max(-1, Math.min(1, value));

/** Starts following and returns what stops it. */
export function followPointer(root: HTMLElement): () => void {
	const page = root.ownerDocument;
	const view = page.defaultView;
	if (!view) {
		return () => undefined;
	}
	const now = { x: 0, y: 0 };
	const aim = { x: 0, y: 0 };
	let frame = 0;
	let last = 0;

	const step = (at: number) => {
		const pull = 1 - Math.exp(-EASE * Math.min(0.05, (at - last) / 1000));
		last = at;
		now.x += (aim.x - now.x) * pull;
		now.y += (aim.y - now.y) * pull;
		root.style.setProperty("--px", now.x.toFixed(4));
		root.style.setProperty("--py", now.y.toFixed(4));
		const far = Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y);
		frame = far > DONE ? view.requestAnimationFrame(step) : 0;
	};
	const go = () => {
		if (!frame) {
			last = view.performance.now();
			frame = view.requestAnimationFrame(step);
		}
	};
	const onPointer = (event: PointerEvent) => {
		if (event.pointerType === "touch") {
			return;
		}
		aim.x = clamp((event.clientX / view.innerWidth) * 2 - 1);
		aim.y = clamp((event.clientY / view.innerHeight) * 2 - 1);
		go();
	};
	const onScroll = (event: Event) => {
		const target =
			event.target === page ? page.scrollingElement : (event.target as Element);
		// A list inside the page is not the page.
		if (target && target.clientHeight >= view.innerHeight * 0.6) {
			aim.y = clamp((target.scrollTop / SCROLL) * 2);
			go();
		}
	};

	if (view.matchMedia("(pointer: coarse)").matches) {
		page.addEventListener("scroll", onScroll, { capture: true, passive: true });
	} else {
		page.addEventListener("pointermove", onPointer, { passive: true });
	}
	return () => {
		view.cancelAnimationFrame(frame);
		page.removeEventListener("scroll", onScroll, { capture: true });
		page.removeEventListener("pointermove", onPointer);
	};
}
