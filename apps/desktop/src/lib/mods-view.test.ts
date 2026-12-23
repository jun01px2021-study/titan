/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { readView } from "./mods-view";

describe("what the Mods page keeps", () => {
	test("the category, the order and the view come back, the search doesn't", () => {
		expect(
			readView('{"category":12,"query":"hud","sort":"newest","view":"compact"}')
		).toEqual({ category: 12, query: "", sort: "newest", view: "compact" });
	});

	test("only what makes sense comes back", () => {
		const start = { category: null, query: "", sort: "popular", view: "grid" };
		for (const saved of [
			null,
			"null",
			"{",
			'{"category":"12","sort":"best","view":"tiles"}',
			'{"category":-1}',
			'{"category":1.5}',
		]) {
			expect(readView(saved)).toEqual(start as ReturnType<typeof readView>);
		}
	});
});
