import { describe, expect, test } from "bun:test";
import { author, message } from "@/components/chat/chat-test-fixtures";
import { type Entry, messageEntry } from "@/components/chat/message-groups";
import { keepNewest, SPARE_LINES } from "./feed-limit";

const line = (minute: number): Entry => messageEntry(message("a", minute));

const join = (minute: number): Entry => ({
	ev: {
		at: new Date(minute * 60_000).toISOString(),
		author: author("p"),
		id: `j${minute}`,
		kind: "join",
		serverName: "Titan #1",
	},
	id: `ev:j${minute}`,
	kind: "event",
});

const many = (count: number, make: (minute: number) => Entry) =>
	Array.from({ length: count }, (_, minute) => make(minute));

describe("lines an open channel keeps (#1819)", () => {
	test("nothing goes until the spare lines are used up", () => {
		expect(keepNewest(many(10 + SPARE_LINES, line), 10)).toBeNull();
	});

	test("the oldest lines go and history reads on from the oldest one left", () => {
		const all = many(11 + SPARE_LINES, line);
		const kept = keepNewest(all, 10);
		expect(kept?.entries).toEqual(all.slice(-10));
		expect(kept?.dropped).toEqual(all.slice(0, -10).map((e) => e.id));
		expect(kept?.before).toBe(all.at(-10)?.id ?? "");
	});

	test("history reads on from a message, not from a join line above it", () => {
		const talk = line(1000);
		const all = [...many(20 + SPARE_LINES, join), talk];
		const kept = keepNewest(all, 10);
		expect(kept?.entries).toEqual(all.slice(-10));
		expect(kept?.before).toBe(talk.id);
	});

	test("the last message stays when only join lines came after it", () => {
		const talk = line(0);
		const joins = many(20 + SPARE_LINES, join);
		const kept = keepNewest([talk, ...joins], 10);
		expect(kept?.entries).toEqual([talk, ...joins.slice(-10)]);
		expect(kept?.before).toBe(talk.id);
		expect(kept?.dropped).not.toContain(talk.id);
	});

	test("a busy day never grows past the limit", () => {
		let shown: Entry[] = [];
		for (let minute = 0; minute < 2000; minute += 1) {
			shown = [...shown, line(minute)];
			shown = keepNewest(shown, 10)?.entries ?? shown;
			expect(shown.length).toBeLessThanOrEqual(10 + SPARE_LINES);
		}
		expect(shown.at(-1)?.kind).toBe("msg");
	});
});
