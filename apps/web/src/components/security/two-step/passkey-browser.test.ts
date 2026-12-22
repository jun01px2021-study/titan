/// <reference types="bun" />
import { expect, test } from "bun:test";

import { deviceName } from "./passkey-browser";

test("a new passkey is named after the device", () => {
	expect(
		deviceName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0")
	).toBe("Windows PC");
	expect(
		deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)")
	).toBe("iPhone");
	// Android says Linux as well: the phone wins.
	expect(deviceName("Mozilla/5.0 (Linux; Android 16; Pixel 10)")).toBe(
		"Android phone"
	);
	expect(deviceName("something else")).toBe("Passkey");
});
