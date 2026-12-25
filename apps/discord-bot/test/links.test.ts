// Every link the bot puts in a reply (buttons and embed titles) must be a page
// of the website (apps/web), so no reply sends a member to a 404.
import { describe, expect, test } from "bun:test";
import { join } from "node:path";

import { Glob } from "bun";

import { createCommands } from "../src/commands";
import { BOARDS } from "../src/definitions";
import { interactionSchema } from "../src/interaction";
import { command, fakeBackend, ID } from "./fixtures";
import { SERVER_ID } from "./game-fixtures";

const SITE = "https://hype.example.com";
const WEB_APP = join(import.meta.dir, "..", "..", "web", "src", "app");
const STEAM_ID_AT_END = /\d{17}$/;

/** Next app-router pages as segment lists, route groups dropped ("[x]" = any one segment). */
function webPages(): string[][] {
	const pages: string[][] = [];
	for (const file of new Glob("**/page.tsx").scanSync(WEB_APP)) {
		pages.push(
			file
				.replaceAll("\\", "/")
				.split("/")
				.slice(0, -1)
				.filter((s) => !(s.startsWith("(") && s.endsWith(")")))
		);
	}
	return pages;
}

const isPage = (pages: string[][], path: string) => {
	const parts = path.split("/").filter(Boolean);
	return pages.some(
		(page) =>
			page.length === parts.length &&
			page.every((s, i) => s.startsWith("[") || s === parts[i])
	);
};

interface ReplyLinks {
	data?: {
		components?: { components?: { url?: string }[] }[];
		embeds?: { url?: string }[];
	};
}

function urlsOf(res: unknown): string[] {
	const { data } = res as ReplyLinks;
	const buttons = (data?.components ?? []).flatMap((row) =>
		(row.components ?? []).map((c) => c.url)
	);
	const embeds = (data?.embeds ?? []).map((e) => e.url);
	return [...buttons, ...embeds].filter((u): u is string => Boolean(u));
}

describe("links in replies", () => {
	test("point at pages that exist on the website", async () => {
		const handle = createCommands({
			backend: fakeBackend().backend,
			color: 0,
			siteName: "Hype",
			siteUrl: SITE,
		});
		const payloads = [
			...BOARDS.map((board) =>
				command("leaderboard", ID.nobody, [
					{ name: "board", type: 3, value: board },
				])
			),
			// Own rank, rank by user and by name, and the not-linked answer.
			command("rank", ID.alpha),
			command("rank", ID.nobody, [{ name: "user", type: 6, value: ID.bravo }]),
			command("rank", ID.nobody, [{ name: "player", type: 3, value: "Alpha" }]),
			command("rank", ID.nobody),
			command("link", ID.alpha),
			command("link", ID.nobody),
			command("sharing", ID.nobody),
			command("profile", ID.alpha),
			command("season", ID.alpha),
			command("servers", ID.nobody),
		];
		const urls = new Set<string>();
		for (const payload of payloads) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential by design
			const res = await handle(interactionSchema.parse(payload));
			for (const url of urlsOf(res)) {
				urls.add(url);
			}
		}

		const all = [...urls].map((u) => {
			expect(u.startsWith(`${SITE}/`)).toBe(true);
			return new URL(u).pathname;
		});
		// A join button is the one link that is no page: the API hands it to Steam.
		expect(all.filter((p) => p.startsWith("/api/"))).toEqual([
			`/api/servers/${SERVER_ID}/connect`,
		]);
		const paths = all.filter((p) => !p.startsWith("/api/"));
		// The pages the bot links to: a new link has to be added here on purpose.
		const kinds = new Set(
			paths.map((p) => p.replace(STEAM_ID_AT_END, ":steamId"))
		);
		expect([...kinds].sort()).toEqual([
			"/guilds/FIX",
			"/leaderboards/career",
			"/leaderboards/countries",
			"/leaderboards/dodgeball",
			"/leaderboards/seasons",
			"/servers",
			"/settings/connections",
			"/u/:steamId",
		]);

		const pages = webPages();
		expect(pages.length).toBeGreaterThan(10);
		expect(isPage(pages, "/u/76561198300000001")).toBe(true);
		expect(isPage(pages, "/no-such-page")).toBe(false);
		for (const path of paths) {
			expect(isPage(pages, path), `${path} is not a page of apps/web`).toBe(
				true
			);
		}
	});
});
