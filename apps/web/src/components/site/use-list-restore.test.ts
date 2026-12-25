import { afterAll, beforeAll, expect, test } from "bun:test";

import { cameBack } from "./use-list-restore";

/** A window with only what the check reads: the event that runs right now. */
const page: { event: { type: string } | undefined } = { event: undefined };
const before = Object.getOwnPropertyDescriptor(globalThis, "window");

beforeAll(() => {
	Object.defineProperty(globalThis, "window", {
		configurable: true,
		value: page,
		writable: true,
	});
});

afterAll(() => {
	if (before) {
		Object.defineProperty(globalThis, "window", before);
	} else {
		Reflect.deleteProperty(globalThis, "window");
	}
});

test("a list the router draws while Back still runs came from Back", () => {
	expect(cameBack()).toBe(false);

	page.event = { type: "popstate" };
	expect(cameBack()).toBe(true);

	page.event = { type: "click" };
	expect(cameBack()).toBe(false);
});
