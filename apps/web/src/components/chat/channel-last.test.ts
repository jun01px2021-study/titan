import { describe, expect, test } from "bun:test";
import { channelStub } from "@/components/chat/channel-identity";
import {
	NO_LASTS,
	withLasts,
	withMessage,
	withoutMessage,
	withoutPlayers,
} from "@/components/chat/channel-last";
import { channel, message } from "@/components/chat/chat-test-fixtures";

const SERVER = channel();
const OTHER = channel({ id: "203.0.113.6:27015" });
const GLOBAL = channelStub("global");
const ALL = [GLOBAL, SERVER, OTHER];

const lines = (lasts: typeof NO_LASTS, channels = ALL) =>
	withLasts(channels, lasts).map((c) => c.last?.message ?? null);

describe("the newest message of each channel (#2036)", () => {
	const first = message("1", 1, { channel: SERVER.id, message: "first" });
	const second = message("2", 2, { channel: OTHER.id, message: "second" });
	const both = withMessage(withMessage(NO_LASTS, first), second);

	test("a server's message shows on its row and on Global's", () => {
		expect(lines(withMessage(NO_LASTS, first))).toEqual([
			"first",
			"first",
			null,
		]);
		expect(lines(both)).toEqual(["second", "first", "second"]);
	});

	test("a deleted message leaves every line it stood on", () => {
		expect(lines(withoutMessage(both, second.id))).toEqual([
			null,
			"first",
			null,
		]);
	});

	test("so do a blocked player's", () => {
		expect(lines(withoutPlayers(both, ["2"]))).toEqual([null, "first", null]);
		expect(lines(withoutPlayers(both, []))).toEqual(lines(both));
	});

	test("the list's own line stays while it is the newer one", () => {
		const last = {
			at: new Date(5 * 60_000).toISOString(),
			author: "Kiwi",
			message: "from the list",
			mine: false,
		};
		expect(lines(both, [channel({ last })])).toEqual(["from the list"]);
	});

	test("an offline server keeps no line", () => {
		expect(lines(both, [channel({ joinable: false })])).toEqual([null]);
	});

	test("a long message is one cut line", () => {
		const long = message("1", 1, { message: `a\n${"b".repeat(400)}` });
		const [line] = lines(withMessage(NO_LASTS, long));
		expect(line?.startsWith("a bbb")).toBe(true);
		expect(line?.endsWith("…")).toBe(true);
	});
});
