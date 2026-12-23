/// <reference types="bun" />

// The staff ticket list counts the queue it shows (#857): the header said
// "79 open" over both queues while the Open tab listed the Support queue only.
import { describe, expect, test } from "bun:test";

import { openIn } from "./admin-queues";

const queues = [
	{ count: 2, key: "support", label: "Support" },
	{ count: 77, key: "maps", label: "Maps" },
];

describe("admin ticket queues", () => {
	test("the open count is the shown queue's, not the sum", () => {
		expect(openIn(queues, "support")).toBe(2);
		expect(openIn(queues, "maps")).toBe(77);
		expect(openIn([], "maps")).toBe(0);
	});
});
