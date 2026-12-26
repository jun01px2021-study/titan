import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";

import { ANSWER_LISTENERS, listenersOf, warningText } from "./log";

function warning(stack: string, message = "Too many listeners") {
	const made = new Error(message);
	made.name = "MaxListenersExceededWarning";
	made.stack = stack;
	return made;
}

describe("Node's warnings in the web server's log", () => {
	test("the first of a kind is logged with its place", () => {
		const seen = new Map<string, number>();
		expect(warningText(seen, warning("at a"))).toBe("at a");
		expect(warningText(seen, warning("at b"))).toBe("at b");
	});

	test("the same one again is logged at 10, 100 and 1,000 times only", () => {
		const seen = new Map<string, number>();
		const logged: string[] = [];
		for (let i = 0; i < 1500; i += 1) {
			const text = warningText(seen, warning("at a"));
			if (text) {
				logged.push(text);
			}
		}
		const again = "MaxListenersExceededWarning: Too many listeners";
		expect(logged).toEqual([
			"at a",
			`${again} (10 times)`,
			`${again} (100 times)`,
			`${again} (1000 times)`,
		]);
	});

	test("remembers a limited number of different ones", () => {
		const seen = new Map<string, number>();
		for (let i = 0; i < 5000; i += 1) {
			warningText(seen, warning(`at ${i}`));
		}
		expect(seen.size).toBeLessThan(250);
	});

	test("names the listeners the object has, the most common first", () => {
		const emitter = new EventEmitter();
		emitter.once("close", () => "rare");
		for (let i = 0; i < 3; i += 1) {
			emitter.on("close", () => "common");
		}
		emitter.on("finish", () => "other");
		const lines = listenersOf(
			Object.assign(warning("at a"), { emitter, type: "close" })
		);
		expect(lines).toHaveLength(2);
		expect(lines[0]).toContain("3 x");
		expect(lines[0]).toContain("common");
		expect(lines[1]).toContain("1 x");
		expect(listenersOf(warning("at a"))).toEqual([]);
	});

	/** What the server logs when one answer gets this many listeners. */
	function logOf(listeners: number): string {
		const script = `const { IncomingMessage, ServerResponse } = require("node:http");
			const answer = new ServerResponse(new IncomingMessage(null));
			for (let i = 0; i < ${listeners}; i += 1) answer.on("close", () => i);`;
		const { stderr } = spawnSync(
			"node",
			["--import", "./log.ts", "-e", script],
			{
				cwd: import.meta.dir,
				encoding: "utf8",
				env: { ...process.env, NODE_ENV: "production" },
			}
		);
		return stderr
			.split("\n")
			.filter((line) => line.startsWith("MaxListeners"))
			.join("\n");
	}

	test("an answer passed on from the API is fine, a pile that grows is not", () => {
		expect(logOf(11)).toBe("");
		expect(logOf(ANSWER_LISTENERS + 1)).toContain("21 close listeners added");
	});
});
