import { describe, expect, test } from "bun:test";
import type { CoreNotification } from "@/components/core/types";
import { notificationRows } from "./notification-bundles";
import { notificationText } from "./notification-text";

const START = Date.parse("2026-12-20T12:00:00.000Z");

/** Ana's `minutesAgo` old notification `id` about `/activity/<id>`. */
const note = (
	id: string,
	minutesAgo: number,
	did: string,
	over: Partial<CoreNotification> = {}
): CoreNotification => ({
	actor: { avatar: null, name: "Ana", steamId: "ana" },
	category: "activity",
	createdAt: new Date(START - minutesAgo * 60_000).toISOString(),
	href: `/activity/${id}`,
	id,
	message: `Ana ${did}`,
	read: true,
	title: "New Like",
	type: "social.like",
	viewed: true,
	...over,
});

describe("notification bundles", () => {
	test("likes on several posts close together are one row that opens", () => {
		const [row, ...more] = notificationRows([
			note("1", 1, 'liked your post: "One"'),
			note("2", 3, 'liked your post: "Two"', { read: false }),
			note("3", 50, "liked your post."),
		]);
		expect(more).toEqual([]);
		expect(row?.ids).toEqual(["1", "2", "3"]);
		expect(row?.read).toBe(false);
		expect(row?.bundle?.parts.map((part) => part.item.href)).toEqual([
			"/activity/1",
			"/activity/2",
			"/activity/3",
		]);
		expect(row && notificationText(row)).toEqual({
			action: "liked 3 of your posts",
			detail: null,
			lead: { kind: "players" },
		});
	});

	test("a long pause, another kind or another player starts a new row", () => {
		const bo = {
			actor: { avatar: null, name: "Bo", steamId: "bo" },
			message: 'Bo liked your post: "Four"',
		};
		const rows = notificationRows([
			note("1", 1, 'liked your post: "One"'),
			note("2", 2, 'liked your comment: "Two"'),
			note("3", 3, 'liked your post: "Three"'),
			note("4", 4, "", bo),
			note("5", 90, 'liked your post: "Five"'),
		]);
		expect(rows.map((row) => row.ids)).toEqual([
			["1", "3"],
			["2"],
			["4"],
			["5"],
		]);
		expect(rows.map((row) => Boolean(row.bundle))).toEqual([
			true,
			false,
			false,
			false,
		]);
	});

	test("a post several players liked and rows that wait for an answer stay", () => {
		const rows = notificationRows([
			note("1", 1, 'liked your post: "One"'),
			note("2", 2, "liked your post.", {
				actor: { avatar: null, name: "Bo", steamId: "bo" },
				href: "/activity/1",
				message: "Bo liked your post.",
			}),
			note("3", 3, 'invited you to join their party: "Payload"'),
			note("4", 4, 'invited you to join their party: "Koth"'),
		]);
		expect(rows.map((row) => row.ids)).toEqual([["1", "2"], ["3"], ["4"]]);
		expect(rows.some((row) => row.bundle)).toBe(false);
	});

	test("every kind has its own words", () => {
		const say = (did: string) => {
			const [row] = notificationRows([
				note("1", 1, `${did}: "a"`),
				note("2", 2, `${did}: "b"`),
			]);
			return row && notificationText(row).action;
		};
		expect(say("liked your comment")).toBe("liked 2 of your comments");
		expect(say("replied")).toBe("replied 2 times");
		expect(say("replied to your comment")).toBe("replied to you 2 times");
		expect(say("commented")).toBe("commented 2 times");
		expect(say("has mentioned you in a comment")).toBe("mentioned you 2 times");
		expect(say("posted a comment on your profile")).toBe(
			"posted 2 comments on your profile"
		);
	});
});
