import { describe, expect, test } from "bun:test";

import { OLD_CHROME_BEFORE, oldChromeName } from "./old-chrome";

const CHROME =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
const GAME =
	"Mozilla/5.0 (Windows; U; Windows NT 10.0; en-US; Valve Source Client/0; ) AppleWebKit/537.36 Chrome/126.0.6478.183 Safari/537.36";
/** The crawler of 25 December 2026 (#2032). */
const OLD_CHROME =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";

describe("an old desktop Chrome", () => {
	test("is told apart by its version", () => {
		expect(oldChromeName(OLD_CHROME)).toBe("chrome 145");
		expect(
			oldChromeName(OLD_CHROME.replace("145.0.0.0", "133.0.6943.141"))
		).toBe("chrome 133");
		expect(
			oldChromeName(OLD_CHROME.replace("145", String(OLD_CHROME_BEFORE)))
		).toBeNull();
	});

	test("is not Steam, the game, a phone, another browser or an app", () => {
		const old = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.183";
		for (const agent of [
			CHROME,
			GAME,
			`Mozilla/5.0 (Windows; U; Windows NT 10.0; en-US; Valve Steam GameOverlay/1; ) ${old} Safari/537.36`,
			`Mozilla/5.0 (Linux; Android 10; K) ${old} Mobile Safari/537.36`,
			`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${old} Safari/537.36 Edg/126.0.0.0`,
			`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${old} Electron/31.3.1 Safari/537.36`,
			"Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/126.0.0.0 Safari/537.36",
			"",
			null,
		]) {
			expect(oldChromeName(agent)).toBeNull();
		}
	});
});
