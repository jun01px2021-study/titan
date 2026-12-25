/// <reference types="bun" />

import { describe, expect, mock, test } from "bun:test";
import type { CalendarDetail } from "@hype/contracts/events";

// lib/seo reads the site origin from the env at load; tests have no varlock.
mock.module("@/env", () => ({
	ENV: { NEXT_PUBLIC_APP_URL: "https://titan.tf" },
}));

const { calendarCard, calendarSeo } = await import("./calendar-model");

const POST: CalendarDetail = {
	author: {
		avatar: "https://avatars.steamstatic.com/a.jpg",
		name: "<#ff0000>Medic",
		nameColor: "",
		steamId: "a",
		userId: "a",
	},
	canEdit: false,
	patch: { banner: "", id: "u", number: "4.2" },
	post: {
		banner: "https://media.titan.tf/winter.jpg",
		content: "raw",
		contentHtml:
			'<p>Snow is here.</p><p>The boss is <span class="spoiler">Old Nick</span>.</p>',
		id: "0123456789abcdef01234567",
		patchId: "u",
		pinned: false,
		publishedAt: "2026-12-20T23:30:00.000Z",
		readingTime: "1 min",
		title: "Winter update",
		views: 3,
		visible: true,
	},
	previous: null,
};

describe("calendarCard", () => {
	test("shows the banner, the writer, the text and the day in UTC", () => {
		expect(calendarCard(POST)).toEqual({
			alt: "Winter update, a calendar post by Medic on titan.tf. Posted 20 Dec 2026.",
			art: { kind: "cover", src: "https://media.titan.tf/winter.jpg" },
			facts: [
				{ label: "Posted", value: "20 Dec 2026" },
				{ label: "Update", value: "4.2" },
			],
			kind: "Calendar",
			person: {
				avatar: "https://avatars.steamstatic.com/a.jpg",
				name: "Medic",
			},
			text: "Snow is here. The boss is (spoiler).",
			title: "Winter update",
		});
	});

	test("what is not known is left out", () => {
		const card = calendarCard({
			...POST,
			author: null,
			patch: null,
			post: { ...POST.post, banner: "", contentHtml: "", publishedAt: "" },
		});
		expect(card).toEqual({
			alt: "Winter update, a calendar post on titan.tf.",
			art: { kind: "cover", src: null },
			facts: [],
			kind: "Calendar",
			person: null,
			text: null,
			title: "Winter update",
		});
	});

	test("a hidden post has no card", () => {
		expect(
			calendarCard({ ...POST, post: { ...POST.post, visible: false } })
		).toBeNull();
	});
});

describe("calendarSeo", () => {
	test("describes the post by its text, spoilers masked", () => {
		expect(calendarSeo(POST)).toEqual({
			description: "Snow is here. The boss is (spoiler).",
			title: "Winter update · Calendar",
		});
	});

	test("a post without text names its writer, never its raw source", () => {
		const post = { ...POST.post, contentHtml: "" };
		expect(calendarSeo({ ...POST, post }).description).toBe(
			"A calendar post by Medic."
		);
		expect(calendarSeo({ ...POST, author: null, post }).description).toBe(
			"Winter update, a titan.tf calendar post."
		);
	});
});
