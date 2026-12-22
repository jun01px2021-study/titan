/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { DownloadStatus, statusText } from "./file-download";

describe("DownloadStatus", () => {
	test("idle: only the empty live region, so the first change is heard", () => {
		expect(
			renderToStaticMarkup(<DownloadStatus file={{ href: "/a.zip" }} />)
		).toBe('<span class="sr-only" role="status"></span>');
	});
});

describe("statusText", () => {
	test("says the same while bytes come in, so a reader hears it once", () => {
		const waiting = statusText({ name: "a.zip", phase: "waiting" });
		const reading = (loaded: number) =>
			statusText({
				name: "a.zip",
				phase: "reading",
				progress: { loaded, total: 100 },
			});
		expect(reading(10)).toBe(waiting);
		expect(reading(90)).toBe(waiting);
	});

	test("a browser download claims no progress of its own", () => {
		const text = statusText({ name: "a.exe", phase: "browser" });
		expect(text).toContain("Your browser has a.exe now.");
		expect(text).not.toContain("%");
	});

	test("nothing going on says nothing", () => {
		expect(statusText(null)).toBe("");
	});
});
