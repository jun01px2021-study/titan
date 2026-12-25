import { describe, expect, test } from "bun:test";

import { type UsablePage, whenUsable } from "@/lib/when-usable";

/** A page that loads, falls quiet and lets time pass when told to. */
function fakePage({ idle, readyState }: { idle: boolean; readyState: string }) {
	const loads = new Set<() => void>();
	const quiet = new Map<number, () => void>();
	const timers = new Map<number, { ms: number; start: () => void }>();
	let ids = 0;
	const next = () => {
		ids += 1;
		return ids;
	};
	const page: UsablePage = {
		addEventListener: (_type, listener) => {
			loads.add(listener);
		},
		cancelIdleCallback: (id) => {
			quiet.delete(id);
		},
		clearTimeout: (id) => {
			timers.delete(id);
		},
		document: { readyState },
		removeEventListener: (_type, listener) => {
			loads.delete(listener);
		},
		requestIdleCallback: idle
			? (start) => {
					const id = next();
					quiet.set(id, start);
					return id;
				}
			: undefined,
		setTimeout: (start, ms) => {
			const id = next();
			timers.set(id, { ms, start });
			return id;
		},
	};
	const runAll = (all: (() => void)[]) => {
		for (const run of all) {
			run();
		}
	};
	return {
		fallQuiet: () => {
			const all = [...quiet.values()];
			quiet.clear();
			runAll(all);
		},
		load: () => runAll([...loads]),
		page,
		pass: () => {
			const all = [...timers.values()].map((timer) => timer.start);
			timers.clear();
			runAll(all);
		},
		waiting: () => loads.size + quiet.size + timers.size,
	};
}

/** `whenUsable` on a fake page, counting its starts. */
function begin(options: { idle: boolean; readyState: string }) {
	const fake = fakePage(options);
	let starts = 0;
	const cancel = whenUsable(() => {
		starts += 1;
	}, fake.page);
	return { ...fake, cancel, starts: () => starts };
}

describe("whenUsable", () => {
	test("waits for the page to load, then for a quiet moment", () => {
		const page = begin({ idle: true, readyState: "interactive" });
		page.fallQuiet();
		expect(page.starts()).toBe(0);
		page.load();
		expect(page.starts()).toBe(0);
		page.fallQuiet();
		expect(page.starts()).toBe(1);
		expect(page.waiting()).toBe(0);
	});

	test("on a page that is there already only the quiet moment counts", () => {
		const page = begin({ idle: true, readyState: "complete" });
		page.fallQuiet();
		expect(page.starts()).toBe(1);
	});

	test("without idle callbacks a short pause does", () => {
		const page = begin({ idle: false, readyState: "complete" });
		page.pass();
		expect(page.starts()).toBe(1);
	});

	test("a page that never ends loading starts all the same, once", () => {
		const page = begin({ idle: true, readyState: "interactive" });
		page.pass();
		page.load();
		page.fallQuiet();
		expect(page.starts()).toBe(1);
	});

	test("called off, it never starts", () => {
		for (const readyState of ["interactive", "complete"]) {
			const page = begin({ idle: true, readyState });
			page.cancel();
			page.load();
			page.fallQuiet();
			page.pass();
			expect(page.starts()).toBe(0);
			expect(page.waiting()).toBe(0);
		}
	});
});
