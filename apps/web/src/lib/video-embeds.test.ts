// Which YouTube players in posts play, become a link card or disappear.
import { describe, expect, test } from "bun:test";

import {
	cleanTitle,
	stateOfStatus,
	titleFromWatchPage,
	youtubeEmbedUrl,
	youtubeIdOf,
	youtubeIdOfLink,
	youtubeOembedUrl,
} from "@/lib/video-embeds";

describe("youtubeIdOf", () => {
	test("reads the id of both YouTube player hosts", () => {
		expect(
			youtubeIdOf("https://www.youtube-nocookie.com/embed/ZqxfpIGnOIw")
		).toBe("ZqxfpIGnOIw");
		expect(
			youtubeIdOf("https://www.youtube.com/embed/wkQYqu_aidY?start=4")
		).toBe("wkQYqu_aidY");
	});

	test("leaves other frames and malformed ids alone", () => {
		expect(youtubeIdOf("https://player.vimeo.com/video/76979871")).toBeNull();
		expect(youtubeIdOf("https://www.youtube.com/embed/short")).toBeNull();
		expect(youtubeIdOf("http://www.youtube.com/embed/ZqxfpIGnOIw")).toBeNull();
		expect(
			youtubeIdOf("https://evil.example/www.youtube.com/embed/ZqxfpIGnOIw")
		).toBeNull();
	});
});

describe("youtubeIdOfLink", () => {
	test("reads the links people share", () => {
		for (const link of [
			"https://www.youtube.com/watch?v=ZqxfpIGnOIw&t=12s",
			"https://youtube.com/watch?list=x&v=ZqxfpIGnOIw",
			"https://m.youtube.com/watch?v=ZqxfpIGnOIw",
			"https://music.youtube.com/watch?v=ZqxfpIGnOIw",
			" https://youtu.be/ZqxfpIGnOIw?si=abc ",
			"https://www.youtube.com/shorts/ZqxfpIGnOIw",
			"https://www.youtube.com/live/ZqxfpIGnOIw?feature=share",
			youtubeEmbedUrl("ZqxfpIGnOIw"),
		]) {
			expect(youtubeIdOfLink(link)).toBe("ZqxfpIGnOIw");
		}
	});

	test("refuses other sites, other pages and malformed ids", () => {
		for (const link of [
			"",
			"ZqxfpIGnOIw",
			"https://www.youtube.com/@titan",
			"https://www.youtube.com/watch?v=short",
			"https://youtube.com.evil.example/watch?v=ZqxfpIGnOIw",
			"https://evil.example/watch?v=ZqxfpIGnOIw",
			"https://youtu.be/ZqxfpIGnOIw%22%3E",
			"javascript://youtube.com/watch?v=ZqxfpIGnOIw",
		]) {
			expect(youtubeIdOfLink(link)).toBeNull();
		}
	});

	test("the player's address reads back as the same id", () => {
		expect(youtubeIdOf(youtubeEmbedUrl("ZqxfpIGnOIw"))).toBe("ZqxfpIGnOIw");
	});
});

describe("stateOfStatus", () => {
	test("maps YouTube's oEmbed answers", () => {
		expect(stateOfStatus(200)).toBe("embed");
		expect(stateOfStatus(401)).toBe("link");
		expect(stateOfStatus(403)).toBe("link");
		expect(stateOfStatus(404)).toBe("gone");
		expect(stateOfStatus(429)).toBeNull();
		expect(stateOfStatus(500)).toBeNull();
	});
});

describe("titles", () => {
	test("reads the watch page title with its entities", () => {
		const page =
			'<head><meta name="title" content="TOUR OF DESTRUCTION - TRAILER"><meta name="description" content="x">';
		expect(titleFromWatchPage(page)).toBe("TOUR OF DESTRUCTION - TRAILER");
		expect(
			titleFromWatchPage('<meta name="title" content="Mann &amp; Machine">')
		).toBe("Mann & Machine");
		expect(titleFromWatchPage("<title>YouTube</title>")).toBeNull();
	});

	test("falls back to the player overlay when the meta title is empty", () => {
		const page =
			'<meta name="title" content="">"videoDetails":{"playerOverlayVideoDetailsRenderer":{"title":{"simpleText":"Mann \\u0026 Machine \\"Live\\""}}';
		expect(titleFromWatchPage(page)).toBe('Mann & Machine "Live"');
	});

	test("folds spaces, drops empty titles and caps long ones", () => {
		expect(cleanTitle("  Big   Rock  ")).toBe("Big Rock");
		expect(cleanTitle("   ")).toBeNull();
		expect(cleanTitle(42)).toBeNull();
		const long = cleanTitle("a".repeat(400)) ?? "";
		expect(long.length).toBe(160);
		expect(long.endsWith("…")).toBe(true);
	});

	test("asks oEmbed about the watch page", () => {
		expect(youtubeOembedUrl("ZqxfpIGnOIw")).toBe(
			`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=ZqxfpIGnOIw")}`
		);
	});
});
