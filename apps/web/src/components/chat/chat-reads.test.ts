import { describe, expect, test } from "bun:test";
import { channelReadMark, takeAccountReads } from "./chat-reads";

const at = (minutes: number) =>
	new Date(Date.now() + minutes * 60_000).toISOString();

describe("marks from the account (#2155)", () => {
	test("a channel read further on another device counts as read here", () => {
		const mark = at(5);
		takeAccountReads({ "10.0.0.1:27015": mark });
		expect(channelReadMark("10.0.0.1:27015")).toBe(mark);
	});

	test("a mark never goes back, and channels do not touch each other", () => {
		const mark = at(6);
		takeAccountReads({ "10.0.0.2:27015": mark });
		const other = channelReadMark("10.0.0.3:27015");
		takeAccountReads({ "10.0.0.2:27015": at(2) });
		takeAccountReads(undefined);
		expect(channelReadMark("10.0.0.2:27015")).toBe(mark);
		expect(channelReadMark("10.0.0.3:27015")).toBe(other);
	});

	test("the account knows nothing from before the first visit: no change", () => {
		const since = channelReadMark("10.0.0.4:27015");
		takeAccountReads({ "10.0.0.4:27015": at(-600) });
		expect(channelReadMark("10.0.0.4:27015")).toBe(since);
	});
});
