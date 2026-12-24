import { describe, expect, test } from "bun:test";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { replyAuthor } from "@/components/forum/reply-source";
import { RoleMarks } from "@/components/social/role-mark";

const MARK = /data-role-mark="(\w+)"/gu;
const TAGS = /<[^>]+>/gu;
const WORD = /\w/u;

type Player = ComponentProps<typeof RoleMarks>["player"];
const draw = (player: Player) =>
	renderToStaticMarkup(<RoleMarks player={player} />);
const kinds = (player: Player) =>
	[...draw(player).matchAll(MARK)].map((mark) => mark[1]);

describe("the role marks beside a name (#1502)", () => {
	test("staff with Titan+ show the star, then the heart", () => {
		expect(kinds({ badge: "admin", plus: true })).toEqual(["admin", "plus"]);
		expect(kinds({ badge: { kind: "mod" }, plus: true })).toEqual([
			"mod",
			"plus",
		]);
		expect(kinds({ badge: "root" })).toEqual(["admin"]);
	});

	test("a Titan+ player shows one heart, everyone else nothing", () => {
		expect(kinds({ badge: "plus", plus: true })).toEqual(["plus"]);
		expect(draw({ badge: null, plus: false })).toBe("");
		expect(draw(null)).toBe("");
	});

	test("no role is written as a word", () => {
		const words = draw({ badge: "admin", plus: true }).replace(TAGS, "");
		expect(words).not.toMatch(WORD);
	});

	test("a forum reply keeps the Titan+ of its staff author", () => {
		const author = {
			avatar: "",
			badge: "admin" as const,
			id: "1",
			name: "Demo",
			nameColor: "",
			steamId: "",
		};
		expect(kinds(replyAuthor({ ...author, plus: true }))).toEqual([
			"admin",
			"plus",
		]);
		expect(kinds(replyAuthor(author))).toEqual(["admin"]);
	});
});
