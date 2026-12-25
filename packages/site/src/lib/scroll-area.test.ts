import { afterEach, describe, expect, test } from "bun:test";
import { nearsEnd, watchEnd } from "./scroll-area";

const entry = (top: number, isIntersecting = true) => ({
	boundingClientRect: { top },
	isIntersecting,
});

describe("nearsEnd", () => {
	test("loads while the end of the list is below the reader", () => {
		expect(nearsEnd(entry(900))).toBe(true);
		expect(nearsEnd(entry(2000))).toBe(true);
	});

	test("loads when the end of the list sits at the top edge", () => {
		expect(nearsEnd(entry(64), 64)).toBe(true);
	});

	test("does not load for a reader already past the list", () => {
		expect(nearsEnd(entry(-315))).toBe(false);
		expect(nearsEnd(entry(10), 64)).toBe(false);
	});

	test("does not load while the end is out of range", () => {
		expect(nearsEnd(entry(5000, false))).toBe(false);
	});
});

describe("watchEnd", () => {
	const real = {
		cancelAnimationFrame: globalThis.cancelAnimationFrame,
		IntersectionObserver: globalThis.IntersectionObserver,
		requestAnimationFrame: globalThis.requestAnimationFrame,
	};
	afterEach(() => {
		Object.assign(globalThis, real);
	});

	/** A page whose frames and observers the test runs by hand. */
	const fakePage = () => {
		const frames = new Map<number, () => void>();
		const watched = new Set<unknown>();
		let tell: (entries: unknown[]) => void = () => undefined;
		class FakeObserver {
			constructor(callback: (entries: unknown[]) => void) {
				tell = callback;
			}
			observe(seen: unknown) {
				watched.add(seen);
			}
			disconnect() {
				watched.clear();
			}
		}
		Object.assign(globalThis, {
			cancelAnimationFrame: (id: number) => frames.delete(id),
			IntersectionObserver: FakeObserver,
			requestAnimationFrame: (run: () => void) => {
				frames.set(frames.size + 1, run);
				return frames.size;
			},
		});
		const nextFrame = () => {
			for (const run of frames.values()) {
				run();
			}
			frames.clear();
		};
		return {
			nextFrame,
			see: (seen: unknown) => tell([seen]),
			watched,
		};
	};
	const node = { parentElement: null } as unknown as HTMLElement;

	test("watches from the next frame on and tells when the end is near", () => {
		const page = fakePage();
		let asked = 0;
		const stop = watchEnd(node, "600px", () => {
			asked += 1;
		});
		expect(page.watched.size).toBe(0);
		page.nextFrame();
		expect(page.watched.has(node)).toBe(true);
		page.see(entry(5000, false));
		expect(asked).toBe(0);
		page.see(entry(900));
		expect(asked).toBe(1);
		stop();
		expect(page.watched.size).toBe(0);
	});

	test("stopped before that frame, it never starts", () => {
		const page = fakePage();
		watchEnd(node, "600px", () => undefined)();
		page.nextFrame();
		expect(page.watched.size).toBe(0);
	});
});
