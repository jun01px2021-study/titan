// Authenticator codes against the RFC's own numbers, and how secrets are
// stored (#484). No database.
import { describe, expect, test } from "bun:test";

import {
	cleanRecoveryCode,
	hashRecoveryCode,
	newRecoveryCodes,
	openSecret,
	sealSecret,
} from "./secrets";
import {
	base32,
	matchTotp,
	newTotpSecret,
	totpCode,
	totpKey,
	totpStep,
	totpUri,
} from "./totp";

/** RFC 6238 appendix B, SHA-1, cut to six digits. */
const RFC_SECRET = Buffer.from("12345678901234567890");
const RFC_CODES = [
	[59, "287082"],
	[1_111_111_109, "081804"],
	[1_111_111_111, "050471"],
	[1_234_567_890, "005924"],
	[2_000_000_000, "279037"],
	[20_000_000_000, "353130"],
] as const;

const RECOVERY_CODE = /^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/;

describe("authenticator codes", () => {
	test("match RFC 6238", () => {
		for (const [seconds, code] of RFC_CODES) {
			expect(totpCode(RFC_SECRET, totpStep(seconds * 1000))).toBe(code);
		}
	});

	test("one step early or late is right, two is not", () => {
		const now = 1_234_567_890_000;
		const step = totpStep(now);
		for (const drift of [-1, 0, 1]) {
			expect(
				matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step + drift), now)
			).toBe(step + drift);
		}
		for (const drift of [-2, 2]) {
			expect(
				matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step + drift), now)
			).toBeNull();
		}
		expect(matchTotp(RFC_SECRET, "", now)).toBeNull();
	});

	test("the key and the link", () => {
		expect(base32(RFC_SECRET)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
		expect(totpKey(RFC_SECRET)).toBe("GEZD GNBV GY3T QOJQ GEZD GNBV GY3T QOJQ");
		const uri = totpUri(RFC_SECRET, { account: "a:b c", issuer: "titan.tf" });
		expect(uri).toStartWith("otpauth://totp/titan.tf:a%3Ab%20c?");
		expect(new URL(uri).searchParams.get("secret")).toBe(base32(RFC_SECRET));
		expect(newTotpSecret()).toHaveLength(20);
	});
});

describe("stored secrets", () => {
	const app = "app-secret-of-the-suite";

	test("open for their own account and app secret only", () => {
		const secret = newTotpSecret();
		const sealed = sealSecret(secret, "user-a", app);
		expect(openSecret(sealed, "user-a", app)).toEqual(secret);
		expect(sealSecret(secret, "user-a", app)).not.toBe(sealed);
		expect(() => openSecret(sealed, "user-b", app)).toThrow();
		expect(() => openSecret(sealed, "user-a", "another")).toThrow();
		expect(() => openSecret("v0.abc", "user-a", app)).toThrow("format");
	});

	test("recovery codes: ten, easy to type, bound to the account", () => {
		const codes = newRecoveryCodes();
		expect(new Set(codes).size).toBe(10);
		const [code = ""] = codes;
		expect(code).toMatch(RECOVERY_CODE);
		expect(cleanRecoveryCode(` ${code.toLowerCase()} `)).toBe(
			code.replace("-", "")
		);
		const hash = hashRecoveryCode(code, "user-a", app);
		expect(hashRecoveryCode(code.toLowerCase(), "user-a", app)).toBe(hash);
		expect(hashRecoveryCode(code, "user-b", app)).not.toBe(hash);
	});
});
