import { describe, expect, test } from "bun:test";

import {
	buildStatus,
	compareBuilds,
	isCommitBuild,
	latestReport,
	parseBuild,
} from "./builds";

describe("server builds (version.sp rules)", () => {
	test("parses like Version_Parse", () => {
		expect(parseBuild("2.1.100.1696")).toEqual({
			dev: false,
			parts: [2, 1, 100, 1696],
		});
		expect(parseBuild("3.1.0")).toEqual({ dev: false, parts: [3, 1, 0, 0] });
		expect(parseBuild("3.1.0-dev")).toEqual({ dev: true, parts: [3, 1, 0, 0] });
	});

	test("compares like Version_Compare (>0: published is newer)", () => {
		expect(compareBuilds("2.1.100.1696", "2.1.100.1695")).toBe(1);
		expect(compareBuilds("2.1.100.1696", "2.1.100.1696")).toBe(0);
		expect(compareBuilds("2.1.100.1696", "3.1.0.12")).toBe(-1);
		expect(compareBuilds("3.1.0.12", "3.1.0-dev")).toBe(1);
	});

	test("a release with a new minor or patch is newer (#1414)", () => {
		const releases = [
			"3.1.0.409",
			"3.2.0.410",
			"3.2.1.411",
			"3.3.0.412",
			"3.9.4.900",
			"3.10.0.901",
			"4.0.0.902",
		];
		for (const [i, running] of releases.slice(0, -1).entries()) {
			const published = releases[i + 1] ?? "";
			expect(buildStatus(published, running)).toBe("behind");
			expect(buildStatus(running, published)).toBe("ahead");
		}
	});

	test("status against the published build", () => {
		expect(buildStatus("2.1.100.1696", null)).toBe("unreported");
		expect(buildStatus("2.1.100.1696", "2.1.99.1")).toBe("behind");
		expect(buildStatus("2.1.100.1696", "2.1.100.1696")).toBe("current");
		expect(buildStatus("2.1.100.1696", "3.1.0-dev")).toBe("ahead");
		expect(buildStatus(null, "3.1.0.5")).toBe("unpublished");
	});

	test("a build named after its commit matches only that commit", () => {
		expect(isCommitBuild("53dd838e66b1")).toBe(true);
		expect(isCommitBuild("2.1.100.1696")).toBe(false);
		expect(isCommitBuild("3.1.0-dev")).toBe(false);
		expect(buildStatus("2.1.100.1696", "53dd838e66b1", "fa03bb49")).toBe(
			"unpublished"
		);
		expect(
			buildStatus("53dd838e66b1", "53dd838e66b1", "53dd838e66b18664")
		).toBe("current");
		expect(buildStatus("2.1.100.1700", "53dd838e66b1", "53dd838e")).toBe(
			"current"
		);
	});

	test("the newer report wins; empty reports are ignored", () => {
		const old = new Date("2026-12-12T00:00:00Z");
		const recent = new Date("2026-12-13T00:00:00Z");
		expect(
			latestReport(
				{ at: old, version: "3.1.0.1" },
				{ at: recent, version: "3.1.0.2" }
			)
		).toEqual({ at: recent, version: "3.1.0.2" });
		expect(
			latestReport({ at: recent, version: "" }, { at: old, version: "3.1.0.1" })
		).toEqual({ at: old, version: "3.1.0.1" });
		expect(latestReport({ at: null, version: undefined })).toBeNull();
	});
});
