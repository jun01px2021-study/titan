/**
 * The springs behind the leather wallet (pocket-wallet.tsx): one vertical
 * offset and one tilt per card, plus the pocket's own offset. Values are
 * pixels and degrees, written straight to each element's transform from a
 * requestAnimationFrame loop, so a drag or a flick never re-renders React.
 * The pocket's offset is also how much taller the stage gets (`--pw-grow`),
 * so the wallet makes room for an open card in step with the leather.
 *
 * Calm (reduced motion or the Quiet look): every value jumps to its target
 * and the sheet's plain transition slides it there (`.pw[data-calm]`).
 */

const STIFFNESS = 420;
const DAMPING = 32;
const TILT_STIFFNESS = 300;
const TILT_DAMPING = 20;
/** Longest physics step, so a slow frame does not overshoot. */
const MAX_STEP = 1 / 60;
const REST = 0.05;

interface Body {
	el: HTMLElement | null;
	r: number;
	tr: number;
	ty: number;
	vr: number;
	vy: number;
	y: number;
}

const body = (): Body => ({
	el: null,
	r: 0,
	tr: 0,
	ty: 0,
	vr: 0,
	vy: 0,
	y: 0,
});

const paint = (b: Body) => {
	if (b.el) {
		b.el.style.transform = `translate3d(0, ${b.y.toFixed(2)}px, 0) rotate(${b.r.toFixed(3)}deg)`;
	}
};

export class PocketSprings {
	private readonly cards: Body[] = [];
	private readonly pocket = body();
	private stage: HTMLElement | null = null;
	private frame = 0;
	private last = 0;
	/** The card the pointer holds: it follows the hand, not a spring. */
	private held = -1;
	private calm: boolean;

	constructor(calm = false) {
		this.calm = calm;
	}

	/** Reduced motion or the Quiet look: no springs, no tilt. */
	setCalm(calm: boolean) {
		this.calm = calm;
	}

	card(index: number, el: HTMLElement | null) {
		while (this.cards.length <= index) {
			this.cards.push(body());
		}
		const b = this.cards[index] as Body;
		b.el = el;
		paint(b);
	}

	pocketEl(el: HTMLElement | null) {
		this.pocket.el = el;
		this.paintPocket();
	}

	/** The stage the cards stand on: it grows by the pocket's offset. */
	stageEl(el: HTMLElement | null) {
		this.stage = el;
		this.paintPocket();
	}

	private paintPocket() {
		paint(this.pocket);
		this.stage?.style.setProperty("--pw-grow", `${this.pocket.y.toFixed(2)}px`);
	}

	/** Where a card sits now, in pixels from its place in the stack. */
	offsetOf(index: number): number {
		return this.cards[index]?.y ?? 0;
	}

	/** New resting places. `snap` jumps there (first paint, a resize). */
	aim(cards: readonly number[], pocket: number, snap = false) {
		cards.forEach((y, i) => {
			const b = this.cards[i];
			if (!b) {
				return;
			}
			b.ty = y;
			b.tr = 0;
			if (snap) {
				Object.assign(b, { r: 0, vr: 0, vy: 0, y });
				paint(b);
			}
		});
		this.pocket.ty = pocket;
		if (snap) {
			Object.assign(this.pocket, { vy: 0, y: pocket });
			this.paintPocket();
		}
		this.run();
	}

	/** The pointer moves a card: it sits where the hand is, tilted by it. */
	hold(index: number, y: number, tilt: number) {
		const b = this.cards[index];
		if (!b) {
			return;
		}
		this.held = index;
		b.y = y;
		b.r = this.calm ? 0 : tilt;
		b.vy = 0;
		b.vr = 0;
		paint(b);
	}

	/** The pointer lets go: the card springs on with the hand's speed (px/s). */
	release(velocity: number) {
		const b = this.cards[this.held];
		this.held = -1;
		if (b) {
			b.vy = this.calm ? 0 : velocity;
		}
		this.run();
	}

	stop() {
		cancelAnimationFrame(this.frame);
		this.frame = 0;
	}

	private run() {
		if (this.calm) {
			for (const b of [...this.cards, this.pocket]) {
				if (this.cards[this.held] !== b) {
					Object.assign(b, { r: b.tr, vr: 0, vy: 0, y: b.ty });
					paint(b);
				}
			}
			this.paintPocket();
			return;
		}
		if (this.frame === 0) {
			this.last = performance.now();
			this.frame = requestAnimationFrame(this.tick);
		}
	}

	private readonly tick = (now: number) => {
		// The first frame's time can lie before `run` was called (the browser
		// stamps a frame when it starts, a press is handled inside it). Taken as
		// "no time passed", the loop would stop there and the card never move.
		const passed = (now - this.last) / 1000;
		let dt = passed > 0 ? Math.min(0.064, passed) : MAX_STEP;
		this.last = now;
		let moving = false;
		while (dt > 0) {
			const h = Math.min(dt, MAX_STEP);
			dt -= h;
			this.cards.forEach((b, i) => {
				if (i !== this.held) {
					moving = step(b, h) || moving;
				}
			});
			moving = step(this.pocket, h) || moving;
		}
		for (const b of this.cards) {
			paint(b);
		}
		this.paintPocket();
		this.frame = moving ? requestAnimationFrame(this.tick) : 0;
	};
}

/** One spring step; true while the body still moves. */
function step(b: Body, h: number): boolean {
	b.vy += (STIFFNESS * (b.ty - b.y) - DAMPING * b.vy) * h;
	b.y += b.vy * h;
	b.vr += (TILT_STIFFNESS * (b.tr - b.r) - TILT_DAMPING * b.vr) * h;
	b.r += b.vr * h;
	const still =
		Math.abs(b.ty - b.y) < REST &&
		Math.abs(b.vy) < REST * 10 &&
		Math.abs(b.tr - b.r) < REST &&
		Math.abs(b.vr) < REST * 10;
	if (still) {
		b.y = b.ty;
		b.r = b.tr;
		b.vy = 0;
		b.vr = 0;
	}
	return !still;
}
