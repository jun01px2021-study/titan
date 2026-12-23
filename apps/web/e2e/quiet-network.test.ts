import { describe, expect, test } from "bun:test";

import { NetworkWatch } from "./quiet-network";

const request = (
	type = "fetch",
	{ navigation = false, parent = false } = {}
) => ({
	frame: () => ({ parentFrame: () => (parent ? {} : null) }),
	isNavigationRequest: () => navigation,
	resourceType: () => type as "fetch",
});

function setup() {
	let time = 0;
	const watch = new NetworkWatch(() => time);
	const pass = (ms: number) => {
		time += ms;
	};
	return { pass, watch };
}

describe("NetworkWatch", () => {
	test("an open live stream does not keep the page busy", () => {
		const { pass, watch } = setup();
		watch.started(request("eventsource"));
		pass(499);
		expect(watch.quiet()).toBe(false);
		pass(1);
		expect(watch.quiet()).toBe(true);
	});

	test("a request on the way keeps the page busy, and its end starts the count", () => {
		const { pass, watch } = setup();
		const slow = request();
		watch.started(request("eventsource"));
		watch.started(slow);
		pass(10_000);
		expect(watch.quiet()).toBe(false);
		watch.ended(slow);
		expect(watch.quiet()).toBe(false);
		pass(500);
		expect(watch.quiet()).toBe(true);
	});

	test("a new wait counts from its own start", () => {
		const { pass, watch } = setup();
		watch.started(request("eventsource"));
		pass(5000);
		watch.restart();
		expect(watch.quiet()).toBe(false);
		pass(500);
		expect(watch.quiet()).toBe(true);
	});

	test("without a stream it waits longer", () => {
		const { pass, watch } = setup();
		pass(1999);
		expect(watch.quiet()).toBe(false);
		pass(1);
		expect(watch.quiet()).toBe(true);
	});

	test("a new document forgets the old one, a frame inside it does not", () => {
		const { pass, watch } = setup();
		watch.started(request("eventsource"));
		watch.started(request());
		const doc = request("document", { navigation: true });
		watch.started(doc);
		watch.ended(doc);
		pass(500);
		expect(watch.quiet()).toBe(false);
		pass(1500);
		expect(watch.quiet()).toBe(true);
		watch.started(request());
		watch.started(request("document", { navigation: true, parent: true }));
		pass(5000);
		expect(watch.quiet()).toBe(false);
	});
});
