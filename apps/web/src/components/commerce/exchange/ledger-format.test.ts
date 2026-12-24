/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { formatPlayTime, formatSigned, signTone } from "./ledger-format";

describe("amounts on the exchange pages", () => {
	test("the sign is always written, zero has none", () => {
		expect(formatSigned("credits", 1250)).toBe("+$12.50");
		expect(formatSigned("credits", -1250)).toBe("−$12.50");
		expect(formatSigned("gems", 1200)).toBe("+1,200");
		expect(formatSigned("gems", 0)).toBe("0");
		expect(signTone(5)).toBe("text-success");
		expect(signTone(-5)).toBe("text-destructive");
		expect(signTone(0)).toBe("text-muted-foreground");
	});

	test("play time reads like the referral page says it", () => {
		expect(formatPlayTime(70 * 60)).toBe("1 h 10 min");
		expect(formatPlayTime(2 * 3600)).toBe("2 h");
		expect(formatPlayTime(45 * 60)).toBe("45 min");
		expect(formatPlayTime(0)).toBe("0 min");
		expect(formatPlayTime(-5)).toBe("0 min");
	});
});
