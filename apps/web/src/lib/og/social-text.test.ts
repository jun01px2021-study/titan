/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { countFact, firstPicture, personOf } from "./social-text";

const img = (name: string, more = "") =>
	`<img src="https://media.titan.tf/${name}.webp" alt="" loading="lazy"${more} />`;
const url = (name: string) => `https://media.titan.tf/${name}.webp`;

describe("firstPicture", () => {
	test("takes the first picture and decodes its address", () => {
		expect(firstPicture(`<p>Look</p><p>${img("a")}${img("b")}</p>`)).toBe(
			url("a")
		);
		expect(
			firstPicture('<p><img src="https://i.imgur.com/a.png?x=1&amp;y=2"></p>')
		).toBe("https://i.imgur.com/a.png?x=1&y=2");
	});

	test("never takes one in a spoiler, of either formatter", () => {
		const spoilers = [
			`<p><span class="spoiler">${img("a")}</span></p>`,
			`<div class="spoiler"><div><p>${img("a")}</p></div>${img("b")}</div>`,
			`<span class="fm-spoiler">x <span>y</span> ${img("a")}</span>`,
			`<span role="button" class="spoiler" tabindex="0">${img("a")}</span>`,
			`<div class="text-center spoiler">${img("a")}</div>`,
		];
		for (const html of spoilers) {
			expect(firstPicture(html)).toBeNull();
			expect(firstPicture(`${html}${img("open")}`)).toBe(url("open"));
		}
	});

	test("skips icons, not wide or tall pictures", () => {
		const icon = img("icon", ' width="32" height="32"');
		expect(firstPicture(icon)).toBeNull();
		expect(firstPicture(`${icon}${img("a", ' width="40"')}`)).toBe(url("a"));
	});

	test("skips emotes and addresses that are not https", () => {
		expect(
			firstPicture(
				`<p>${img("e", ' class="emote"')}${img("f", ' class="fm-emote"')}</p>`
			)
		).toBeNull();
		expect(firstPicture('<img src="http://example.com/a.png">')).toBeNull();
		expect(firstPicture("<p>No picture</p>")).toBeNull();
	});
});

describe("personOf", () => {
	test("cleans the name and leaves an empty avatar out", () => {
		expect(personOf({ avatar: "", name: "#ff0000Heavy" })).toEqual({
			avatar: null,
			name: "Heavy",
		});
	});

	test("is null for a player who is gone", () => {
		expect(personOf(null)).toBeNull();
		expect(personOf({ avatar: "", name: "Unknown" })).toBeNull();
	});
});

test("countFact leaves out zero and a missing count", () => {
	expect(countFact(1, "Like")).toEqual([{ label: "Like", value: "1" }]);
	expect(countFact(1200, "Reply", "Replies")).toEqual([
		{ label: "Replies", value: "1,200" },
	]);
	expect(countFact(0, "Like")).toEqual([]);
	expect(countFact(undefined, "Like")).toEqual([]);
});
