// The wheel and two fingers on the item viewer's stage (#2037). One finger or
// the mouse turns the figure: that is the figure's own (tf-stage turn.ts,
// worn-look engine-turn.ts). When a second finger lands the figure lets go of
// the first one, so a pinch neither turns it nor counts as a click.

/** How much one pixel of wheel zooms; a trackpad pinch moves far fewer. */
const WHEEL = 0.0015;
const TRACKPAD = 0.01;
/** The pixels of one line, for a wheel that counts in lines. */
const LINE = 16;

/** What a turn of the wheel multiplies the zoom by. */
export function wheelFactor({
	ctrlKey,
	deltaMode,
	deltaY,
}: Pick<WheelEvent, "ctrlKey" | "deltaMode" | "deltaY">): number {
	const pixels = deltaMode === 0 ? deltaY : deltaY * LINE;
	return Math.exp(-pixels * (ctrlKey ? TRACKPAD : WHEEL));
}

/** Two fingers on the stage: how far apart they are now against before. */
export function createPinch() {
	const fingers = new Map<number, { x: number; y: number }>();
	let apart = 0;
	const distance = () => {
		const [a, b] = [...fingers.values()];
		return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
	};
	return {
		active: () => fingers.size === 2,
		/** Answers whether the finger is one of the two; a third never is. */
		down: (id: number, x: number, y: number): boolean => {
			if (fingers.size === 2) {
				return false;
			}
			fingers.set(id, { x, y });
			apart = distance();
			return true;
		},
		/** What to multiply the zoom by, null when this is no pinch. */
		move: (id: number, x: number, y: number): number | null => {
			if (!fingers.has(id)) {
				return null;
			}
			fingers.set(id, { x, y });
			if (fingers.size < 2) {
				return null;
			}
			const now = distance();
			const factor = apart > 0 && now > 0 ? now / apart : 1;
			apart = now;
			return factor;
		},
		up: (id: number) => {
			fingers.delete(id);
		},
	};
}

/** Zooms with the wheel and two fingers on `host`; answers how to stop. */
export function wireZoom(
	host: HTMLElement,
	zoomBy: (factor: number) => void
): () => void {
	const pinch = createPinch();
	let first: { id: number; target: EventTarget } | null = null;
	/** Our own event is on its way to the figure. */
	let lettingGo = false;
	const onWheel = (event: WheelEvent) => {
		event.preventDefault();
		zoomBy(wheelFactor(event));
	};
	const onDown = (event: PointerEvent) => {
		if (event.pointerType !== "touch") {
			return;
		}
		const pinching = pinch.active();
		const counted = pinch.down(event.pointerId, event.clientX, event.clientY);
		if (!(pinching || pinch.active())) {
			first = event.target && { id: event.pointerId, target: event.target };
			return;
		}
		event.stopPropagation();
		if (counted && first) {
			lettingGo = true;
			first.target.dispatchEvent(
				new PointerEvent("pointercancel", { pointerId: first.id })
			);
			lettingGo = false;
		}
	};
	const onMove = (event: PointerEvent) => {
		const factor = pinch.move(event.pointerId, event.clientX, event.clientY);
		if (factor !== null) {
			event.stopPropagation();
			zoomBy(factor);
		}
	};
	const onUp = (event: PointerEvent) => {
		if (!lettingGo) {
			pinch.up(event.pointerId);
		}
	};
	// Before the figure hears them. The wheel must be able to hold the page.
	host.addEventListener("wheel", onWheel, { passive: false });
	host.addEventListener("pointerdown", onDown, true);
	host.addEventListener("pointermove", onMove, true);
	host.addEventListener("pointerup", onUp, true);
	host.addEventListener("pointercancel", onUp, true);
	return () => {
		host.removeEventListener("wheel", onWheel);
		host.removeEventListener("pointerdown", onDown, true);
		host.removeEventListener("pointermove", onMove, true);
		host.removeEventListener("pointerup", onUp, true);
		host.removeEventListener("pointercancel", onUp, true);
	};
}
