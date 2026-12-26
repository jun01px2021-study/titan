import { expect, test } from "bun:test";
import type { CoreNotification } from "@/components/core/types";
import { groupByDay } from "./notification-view";

const at = (createdAt: string): CoreNotification => ({
	actor: null,
	category: "activity",
	createdAt,
	href: "/activity/1",
	id: createdAt,
	message: "",
	read: true,
	title: "New Like",
	type: "post.like",
	viewed: true,
});

// The server's page and the first render in the browser both use UTC days, so
// they match whatever time zone the viewer is in.
test("UTC days split at midnight UTC in every time zone", () => {
	const groups = groupByDay(
		[
			at("2026-12-26T00:00:00.000Z"),
			at("2026-12-25T23:59:59.000Z"),
			at("2026-12-25T00:00:00.000Z"),
			at("2026-12-20T00:00:00.000Z"),
			at("2026-12-01T00:00:00.000Z"),
			at("2026-11-30T23:59:59.000Z"),
		],
		true,
		new Date("2026-12-26T07:00:00.000Z")
	);
	expect(groups.map((g) => [g.label, g.items.length])).toEqual([
		["Today", 1],
		["Yesterday", 2],
		["This week", 1],
		["December 2026", 1],
		["November 2026", 1],
	]);
});

test("the viewer's own days split at their midnight", () => {
	const now = new Date(2026, 11, 26, 15);
	const groups = groupByDay(
		[
			at(new Date(2026, 11, 26).toISOString()),
			at(new Date(2026, 11, 25, 23, 59).toISOString()),
		],
		false,
		now
	);
	expect(groups.map((g) => g.label)).toEqual(["Today", "Yesterday"]);
});
