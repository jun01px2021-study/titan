// A release that is out for Windows, before its Mac files are added: what its
// latest.json says about the Mac (mac-feed.ts).
import { expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { keptMacDownload, MAC_DOWNLOAD } from "../release/mac-feed";
import {
	CLI_TIMEOUT_MS,
	claimScratch,
	latestOf,
	manifestOf,
	runManifestCli,
	stageAll,
} from "./desktop-release-fixtures";

claimScratch();

const ORIGIN = "https://downloads.titan.tf";
const DMG = {
	signature: "sig-dmg",
	url: `${ORIGIN}/launcher/releases/0.0.9/Titan.Launcher_0.0.9_aarch64.dmg`,
	sha256: "ab".repeat(32),
	size: 15,
};
const MAC_APP = {
	...DMG,
	url: `${ORIGIN}/launcher/releases/0.0.9/T.app.tar.gz`,
};
const LIVE = {
	version: "0.0.9",
	platforms: {
		"darwin-aarch64": MAC_APP,
		"darwin-aarch64-app": MAC_APP,
		[MAC_DOWNLOAD]: DMG,
		"windows-x86_64": { ...DMG, url: "https://example.com/old.exe" },
	},
};
const WINDOWS_FILES = {
	"Titan.Launcher_0.1.0_x64-setup.exe": "nsis",
	"Titan.Launcher_0.1.0_x64-setup.exe.sig": "sig-nsis",
};
const MAC_FILES = {
	"Titan Launcher.app.tar.gz": "tar",
	"Titan Launcher.app.tar.gz.sig": "sig-tar",
};

test("a Windows release keeps the last Mac disk image, but no update that reads latest.json itself", () => {
	const dir = stageAll("keep-mac", { "windows-x86_64": WINDOWS_FILES });
	manifestOf(dir, { baseUrl: ORIGIN, liveFeed: LIVE });
	const { platforms, version } = latestOf(dir);
	expect(version).toBe("0.1.0");
	expect(Object.keys(platforms).sort()).toEqual([
		MAC_DOWNLOAD,
		"windows-x86_64",
		"windows-x86_64-nsis",
	]);
	expect(platforms[MAC_DOWNLOAD]).toEqual(DMG);
	expect(platforms["windows-x86_64"]).toMatchObject({
		url: expect.stringContaining("/0.1.0/"),
	});
});

test("a release with a Mac build never takes the old one", () => {
	const dir = stageAll("keep-mac-both", {
		"darwin-aarch64": MAC_FILES,
		"windows-x86_64": WINDOWS_FILES,
	});
	expect(() => manifestOf(dir, { baseUrl: ORIGIN, liveFeed: LIVE })).toThrow(
		"without a Mac build"
	);
});

test.each([
	["no feed", null],
	["no disk image", { platforms: {} }],
	["another host", { url: DMG.url.replace("downloads.", "files.") }],
	["a way out of the folder", { url: `${ORIGIN}/launcher/releases/../x.dmg` }],
	["not a disk image", { url: MAC_APP.url }],
	["no signature", { signature: "" }],
	["a bad hash", { sha256: "xyz" }],
	["no size", { size: undefined }],
])("a live feed with %s fails", (_label, change) => {
	const live =
		change === null || "platforms" in change
			? change
			: { platforms: { [MAC_DOWNLOAD]: { ...DMG, ...change } } };
	expect(() => keptMacDownload(live, ORIGIN)).toThrow("no usable");
});

test(
	"the workflow passes the live feed as a file",
	() => {
		const dir = stageAll("keep-mac-cli", { "windows-x86_64": WINDOWS_FILES });
		const live = join(dir, "..", "live.json");
		writeFileSync(live, JSON.stringify(LIVE));
		const run = runManifestCli(dir, "--base-url", ORIGIN, "--keep-mac", live);
		expect(run.stderr).toBe("");
		expect(run.status).toBe(0);
		expect(latestOf(dir).platforms[MAC_DOWNLOAD]).toEqual(DMG);
	},
	CLI_TIMEOUT_MS
);
