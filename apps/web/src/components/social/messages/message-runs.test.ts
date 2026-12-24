import { describe, expect, test } from "bun:test";

import { endsRun, type RunMessage } from "./message-runs";

interface Message extends RunMessage {
	read?: boolean;
}

const at = (minute: number) =>
	new Date(Date.UTC(2026, 11, 24, 12, minute)).toISOString();
const ana = { steamId: "76561198000000001" };
const bo = { steamId: "76561198000000002" };
const isRead = (message: Message) => message.read === true;
const ends = (message: Message, next?: Message) =>
	endsRun(message, next, isRead);

describe("endsRun", () => {
	test("the newest message ends its run", () => {
		expect(ends({ at: at(0), mine: true })).toBe(true);
	});

	test("messages by one player shortly after each other are one run", () => {
		expect(ends({ at: at(0), mine: true }, { at: at(4), mine: true })).toBe(
			false
		);
		expect(ends({ at: at(0), mine: true }, { at: at(5), mine: true })).toBe(
			true
		);
	});

	test("another player starts a new run", () => {
		expect(ends({ at: at(0), mine: true }, { at: at(1), mine: false })).toBe(
			true
		);
		expect(
			ends(
				{ at: at(0), mine: false, sender: ana },
				{ at: at(1), mine: false, sender: bo }
			)
		).toBe(true);
		expect(
			ends(
				{ at: at(0), mine: false, sender: ana },
				{ at: at(1), mine: false, sender: ana }
			)
		).toBe(false);
	});

	test("the last message that was read ends its run", () => {
		expect(
			ends({ at: at(0), mine: true, read: true }, { at: at(1), mine: true })
		).toBe(true);
	});
});
