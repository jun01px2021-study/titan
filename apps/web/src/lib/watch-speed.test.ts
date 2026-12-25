import { afterEach, describe, expect, test } from "bun:test";

import { watchSpeed } from "@/lib/watch-speed";

const NAMES = ["document", "navigator", "window"] as const;
const before = NAMES.map((name) =>
	Object.getOwnPropertyDescriptor(globalThis, name)
);

const put = (name: (typeof NAMES)[number], value: unknown) =>
	Object.defineProperty(globalThis, name, {
		configurable: true,
		value,
		writable: true,
	});

/** A loaded page on a device with `cores`; `quiet` is its quiet moment. */
function loadedPage(cores: number) {
	const quiet: (() => void)[] = [];
	const timers = new Set<number>();
	const document = {
		createElement: () => ({
			getContext: () => ({
				getExtension: () => null,
				getParameter: () => "ANGLE (NVIDIA GeForce RTX 3060)",
			}),
		}),
		readyState: "complete",
	};
	put("document", document);
	put("navigator", { deviceMemory: 8, hardwareConcurrency: cores });
	put("window", {
		addEventListener: () => undefined,
		cancelIdleCallback: () => {
			quiet.length = 0;
		},
		clearTimeout: (id: number) => {
			timers.delete(id);
		},
		document,
		removeEventListener: () => undefined,
		requestIdleCallback: (start: () => void) => quiet.push(start),
		setTimeout: () => {
			timers.add(1);
			return 1;
		},
	});
	const calm = () => {
		for (const start of quiet.splice(0)) {
			start();
		}
	};
	return { calm, timers };
}

afterEach(() => {
	for (const [i, name] of NAMES.entries()) {
		const had = before[i];
		if (had) {
			Object.defineProperty(globalThis, name, had);
		} else {
			Reflect.deleteProperty(globalThis, name);
		}
	}
});

describe("a weak device", () => {
	test("is found once the page can be used, and nothing looks on", () => {
		const page = loadedPage(2);
		let slow = 0;
		watchSpeed(() => {
			slow += 1;
		});
		expect(slow).toBe(0);
		page.calm();
		expect(slow).toBe(1);
		expect(page.timers.size).toBe(0);
	});

	test("is not looked for after the watching stopped", () => {
		const page = loadedPage(2);
		let slow = 0;
		const stop = watchSpeed(() => {
			slow += 1;
		});
		stop();
		page.calm();
		expect(slow).toBe(0);
	});

	test("a good device is only watched for slow pages", () => {
		const page = loadedPage(8);
		let slow = 0;
		watchSpeed(() => {
			slow += 1;
		});
		page.calm();
		expect(slow).toBe(0);
		expect(page.timers.size).toBe(1);
	});
});
