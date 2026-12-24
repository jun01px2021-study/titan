// When a chat stream sends its client the member list again (pure).
import { describe, expect, test } from "bun:test";

import { CHANNEL_MEMBERS_TTL_MS, memberView } from "./members";

const A = { steamId: "76561198000000001" };
const B = { steamId: "76561198000000002" };
/** A read this long after a line cannot be older than the line. */
const LATER = CHANNEL_MEMBERS_TTL_MS;

describe("memberView", () => {
	test("sends the first list (also an empty one), then only changes", () => {
		const view = memberView(false);
		expect(view.due([], 0)).toBe(true);
		expect(view.due([], 1)).toBe(false);
		expect(view.due([A, B], 2)).toBe(true);
		// The same people in another order (a rename) are no change.
		expect(view.due([B, A], 3)).toBe(false);
		expect(view.due([B], 4)).toBe(true);
	});

	test("somebody going AFK or coming back is a change (#200)", () => {
		const view = memberView(false);
		expect(view.due([A, B], 0)).toBe(true);
		expect(view.due([{ ...A, away: true }, B], 1)).toBe(true);
		expect(view.due([B, { ...A, away: true }], 2)).toBe(false);
		expect(view.due([A, B], 3)).toBe(true);
	});

	test("so is somebody opening the chat on the website (#842)", () => {
		const view = memberView(false);
		expect(view.due([A], 0, { count: 0, people: [] })).toBe(true);
		expect(view.due([A], 1, { count: 1, people: [B] })).toBe(true);
		expect(view.due([A], 2, { count: 1, people: [B] })).toBe(false);
		// Somebody without a name came.
		expect(view.due([A], 3, { count: 2, people: [B] })).toBe(true);
	});

	test("a player who joined and dropped without a leave line goes", () => {
		const view = memberView(false);
		view.due([A], 0);
		view.line("join", B.steamId, 1000);
		// The read may be older than the line: wait for the next one.
		expect(view.due([A], 1000 + LATER - 1)).toBe(false);
		expect(view.due([A], 1000 + LATER)).toBe(true);
		expect(view.due([A], 1000 + LATER * 2)).toBe(false);
	});

	test("a leave line is not undone by an older read", () => {
		const view = memberView(false);
		view.due([A, B], 0);
		view.line("leave", B.steamId, 1000);
		expect(view.due([A, B], 1001)).toBe(false);
		expect(view.due([A], 1002)).toBe(true);
	});

	test("in Global a leave line moves nobody: clients keep them until the next list", () => {
		const view = memberView(true);
		view.due([A, B], 0);
		view.line("leave", B.steamId, 1000);
		expect(view.due([A, B], 1000 + LATER)).toBe(false);
		expect(view.due([A], 1000 + LATER * 2)).toBe(true);
	});
});
