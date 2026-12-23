/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { liteOf } from "./lite";

describe("low performance mode", () => {
	test("is Auto and off until something is saved", () => {
		expect(liteOf(null)).toEqual({ mode: "auto", on: false });
		expect(liteOf("nonsense")).toEqual({ mode: "auto", on: false });
	});

	test("reads a choice, and what Auto found", () => {
		expect(liteOf("on")).toEqual({ mode: "on", on: true });
		expect(liteOf("off")).toEqual({ mode: "off", on: false });
		expect(liteOf("auto-on")).toEqual({ mode: "auto", on: true });
	});
});
