/// <reference types="bun" />

import { describe, expect, mock, test } from "bun:test";
import type { GuildLinkPreview } from "@hype/contracts/guild-social";
import type { GuildDetail } from "@hype/contracts/guilds";

// lib/seo reads the site origin from the env at load; tests have no varlock.
mock.module("@/env", () => ({
	ENV: { NEXT_PUBLIC_APP_URL: "https://titan.tf" },
}));

const { guildInviteSeo, guildLogSeo, guildResultsSeo } = await import(
	"./seo-guild"
);

const guild = {
	description: "Casual pub stompers.",
	memberCap: 20,
	memberCount: 12,
	name: "Mann Co",
	position: 4,
	season: 2,
	seasonScore: 8400,
	tag: "MANN",
};
const detail = { guild } as unknown as GuildDetail;
const link = { guild } as unknown as GuildLinkPreview;

describe("search text of the guild pages", () => {
	test("the log, the results and an invite each say what they are", () => {
		expect(guildLogSeo(detail, [])).toEqual({
			description:
				"The guild log of Mann Co (MANN) on titan.tf: 12 of 20 members.",
			title: "Guild log · [MANN] Mann Co",
		});
		expect(guildResultsSeo(detail)).toEqual({
			description:
				"The results of Mann Co (MANN), a titan.tf guild in Season 2: 12 of 20 members, season score 8,400, rank 4 on the season board.",
			title: "Last week · [MANN] Mann Co",
		});
		expect(guildInviteSeo(link)).toEqual({
			description:
				"You are invited to join Mann Co (MANN), a titan.tf guild: 12 of 20 members, 8 open seats. Casual pub stompers.",
			title: "Join [MANN] Mann Co",
		});
	});
});
