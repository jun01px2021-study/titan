/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { newTradePath } from "./new-trade-path";
import { postOfferHref } from "./posts/types";

const POST = "64b7f0c2a1d3e4f5a6b7c8d9";

describe("newTradePath", () => {
	test("keeps the trade post, at the address its button opens", () => {
		expect(newTradePath({ post: POST, secret: "" })).toBe(
			`/trading/new?post=${POST}`
		);
		expect(newTradePath({ post: POST })).toBe(postOfferHref({ id: POST }));
	});

	test("a post stands above a partner", () => {
		expect(newTradePath({ partner: "42", post: POST, secret: "key" })).toBe(
			`/trading/new?post=${POST}`
		);
	});

	test("keeps the partner, with the secret only when there is one", () => {
		expect(newTradePath({ partner: "42", secret: "a b" })).toBe(
			"/trading/new?partner=42&secret=a+b"
		);
		expect(newTradePath({ partner: "42", secret: "" })).toBe(
			"/trading/new?partner=42"
		);
	});

	test("is the bare page without either", () => {
		expect(newTradePath({})).toBe("/trading/new");
		expect(newTradePath({ secret: "key" })).toBe("/trading/new");
	});
});
