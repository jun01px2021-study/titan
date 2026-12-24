// Counts how often React redraws a page nobody touches. A part that redraws
// itself without end keeps slower parts from ever showing (on a phone the feed
// stayed on its placeholder), and no request or error tells it.
import { expect, type Page } from "@playwright/test";

import { quietNetwork } from "../quiet-network";

/** An idle page redraws for a clock or an answer, not many times a second. */
const MAX_PER_SECOND = 15;
const WINDOW_MS = 3000;
/** Late parts come in once; only a part that redraws without end stays loud. */
const WINDOWS = 4;

interface Redraws {
	/** What redrew by itself, with how often: code start and nearest element. */
	by: Record<string, number>;
	count: number;
}

/** Call before the first page load: React reports to the hook it finds. */
export async function watchRedraws(page: Page): Promise<void> {
	await page.addInitScript(() => {
		interface Fiber {
			alternate: Fiber | null;
			child: Fiber | null;
			memoizedProps: { className?: unknown } | null;
			memoizedState: unknown;
			sibling: Fiber | null;
			tag: number;
			type: unknown;
		}
		const seen: Redraws = { by: {}, count: 0 };
		const element = (from: Fiber | null): string => {
			let at = from;
			while (at && typeof at.type !== "string") {
				at = at.child;
			}
			return at
				? `${at.type}.${String(at.memoizedProps?.className ?? "")}`.slice(0, 90)
				: "nothing";
		};
		const walk = (fiber: Fiber | null) => {
			for (let at = fiber; at; at = at.sibling) {
				const before = at.alternate;
				if (!before || before.child === at.child) {
					continue;
				}
				if (
					typeof at.type === "function" &&
					before.memoizedProps === at.memoizedProps &&
					before.memoizedState !== at.memoizedState
				) {
					const code = String(at.type).slice(0, 160);
					const key = `${element(at.child)} | ${code}`;
					seen.by[key] = (seen.by[key] ?? 0) + 1;
				}
				walk(at.child);
			}
		};
		Object.assign(window, {
			__REACT_DEVTOOLS_GLOBAL_HOOK__: {
				inject: () => 1,
				onCommitFiberRoot: (_id: number, root: { current: Fiber }) => {
					seen.count += 1;
					walk(root.current);
				},
				onCommitFiberUnmount: () => undefined,
				supportsFiber: true,
			},
			titanRedraws: seen,
		});
	});
}

const read = (page: Page) =>
	page.evaluate(() => {
		const { titanRedraws } = window as unknown as { titanRedraws: Redraws };
		return structuredClone(titanRedraws);
	});

/** How often the page redrew in one window, and the parts that did most. */
async function measure(page: Page) {
	const before = await read(page);
	await page.waitForTimeout(WINDOW_MS);
	const after = await read(page);
	const perSecond = (after.count - before.count) / (WINDOW_MS / 1000);
	const most = Object.entries(after.by)
		.map(([part, times]) => ({ part, times: times - (before.by[part] ?? 0) }))
		.filter(({ times }) => times > 0)
		.sort((a, b) => b.times - a.times)
		.slice(0, 5)
		.map(({ part, times }) => `${times}x ${part}`)
		.join("\n");
	return { most, perSecond };
}

/** Fails with the parts that redrew most when the idle page keeps redrawing. */
export async function expectQuiet(page: Page): Promise<void> {
	// Loaded first: what comes in redraws the page too.
	await quietNetwork(page, 15_000);
	let { most, perSecond } = await measure(page);
	for (let i = 1; i < WINDOWS && perSecond >= MAX_PER_SECOND; i += 1) {
		({ most, perSecond } = await measure(page));
	}
	expect(
		perSecond,
		`redraws a second on an idle page, most by:\n${most}`
	).toBeLessThan(MAX_PER_SECOND);
}
