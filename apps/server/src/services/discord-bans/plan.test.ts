// The titan.tf <-> community Discord ban sync plan (#1361): what each side's
// bans make the other side do, and that nothing bounces back.
import { describe, expect, test } from "bun:test";

import {
	type DiscordOriginBan,
	discordReason,
	HONEYPOT_PREFIX,
	type LinkedAccount,
	planSync,
	SITE_PREFIX,
	type SiteBan,
	type SyncState,
	siteReason,
} from "./plan";

const ALICE: LinkedAccount = {
	discordId: "100000000000000001",
	steamId: "76561198000000001",
	userId: "u-alice",
};
const BOB: LinkedAccount = {
	discordId: "100000000000000002",
	steamId: "76561198000000002",
	userId: "u-bob",
};
const STRANGER = "100000000000000099";
const OTHER_BAN = "100000000000000050";
const T0 = new Date("2026-12-01T00:00:00Z");

function state(over: Partial<SyncState> = {}): SyncState {
	const links = [ALICE, BOB];
	return {
		discordBans: new Map([[OTHER_BAN, "spam"]]),
		discordOrigin: [],
		linkByDiscord: new Map(links.map((l) => [l.discordId, l])),
		linksByUser: new Map(links.map((l) => [l.userId, [l]])),
		siteBans: [],
		...over,
	};
}

const siteBan = (over: Partial<SiteBan> = {}): SiteBan => ({
	banId: "b1",
	expiresAt: null,
	reason: "cheating",
	sentTo: [],
	userId: ALICE.userId,
	...over,
});

const fromDiscord = (
	over: Partial<DiscordOriginBan> = {}
): DiscordOriginBan => ({
	active: true,
	banId: "d1",
	createdAt: T0,
	discordLiftedAt: null,
	discordUserId: ALICE.discordId,
	...over,
});

describe("site to Discord", () => {
	test("a site ban bans the linked Discord account with the prefix", () => {
		const actions = planSync(state({ siteBans: [siteBan()] }));
		expect(actions).toEqual([
			{
				banIds: ["b1"],
				discordId: ALICE.discordId,
				kind: "discord-ban",
				reason: `${SITE_PREFIX}cheating`,
			},
		]);
	});

	test("a timed ban says until when", () => {
		const expiresAt = new Date("2027-01-05T10:00:00Z");
		expect(discordReason({ expiresAt, reason: "toxic" })).toBe(
			`${SITE_PREFIX}toxic (until 2027-01-05)`
		);
	});

	test("an account without Discord linked does nothing", () => {
		const actions = planSync(state({ siteBans: [siteBan({ userId: "u-x" })] }));
		expect(actions).toEqual([]);
	});

	test("a ban already on Discord with our prefix is only marked sent", () => {
		const discordBans = new Map([[ALICE.discordId, `${SITE_PREFIX}old`]]);
		const actions = planSync(state({ discordBans, siteBans: [siteBan()] }));
		expect(actions).toEqual([
			{ banIds: ["b1"], discordId: ALICE.discordId, kind: "mark-sent" },
		]);
	});

	test("a sent ban a Discord moderator lifted is not put back", () => {
		const sent = siteBan({ sentTo: [ALICE.discordId] });
		expect(planSync(state({ siteBans: [sent] }))).toEqual([]);
	});

	test("every linked Discord account is banned, each one once", () => {
		const second = { ...ALICE, discordId: STRANGER };
		const linksByUser = new Map([[ALICE.userId, [ALICE, second]]]);
		const bannedIds = (sentTo: string[]) =>
			planSync(state({ linksByUser, siteBans: [siteBan({ sentTo })] })).map(
				(a) => `${a.kind} ${a.discordId}`
			);
		expect(bannedIds([])).toEqual([
			`discord-ban ${ALICE.discordId}`,
			`discord-ban ${STRANGER}`,
		]);
		expect(bannedIds([ALICE.discordId])).toEqual([`discord-ban ${STRANGER}`]);
		expect(bannedIds([ALICE.discordId, STRANGER])).toEqual([]);
	});

	test("a newly linked Discord account does not free the old one", () => {
		const discordBans = new Map([
			[ALICE.discordId, `${SITE_PREFIX}cheating`],
			[STRANGER, `${SITE_PREFIX}cheating`],
		]);
		const sent = siteBan({ sentTo: [STRANGER, ALICE.discordId] });
		expect(planSync(state({ discordBans, siteBans: [sent] }))).toEqual([]);
	});

	test("Discord's own ban of the player stays its own", () => {
		const discordBans = new Map([[ALICE.discordId, "raiding"]]);
		const actions = planSync(
			state({
				discordBans,
				discordOrigin: [fromDiscord()],
				siteBans: [siteBan()],
			})
		);
		expect(actions).toEqual([]);
	});

	test("a lifted or ended site ban lifts the prefixed Discord ban", () => {
		const discordBans = new Map([[ALICE.discordId, `${SITE_PREFIX}cheating`]]);
		expect(planSync(state({ discordBans }))).toEqual([
			{
				banIds: [],
				discordId: ALICE.discordId,
				kind: "discord-unban",
				why: "site-ban-ended",
			},
		]);
	});

	test("a sent ban keeps its Discord account banned after unlinking", () => {
		const discordBans = new Map([[STRANGER, `${SITE_PREFIX}cheating`]]);
		const sent = siteBan({
			sentTo: [STRANGER],
			userId: "u-unlinked",
		});
		expect(planSync(state({ discordBans, siteBans: [sent] }))).toEqual([]);
	});
});

describe("Discord to site", () => {
	test("a Discord ban of a linked account becomes a site ban", () => {
		const discordBans = new Map([[BOB.discordId, "scamming"]]);
		expect(planSync(state({ discordBans }))).toEqual([
			{
				banIds: [],
				discordId: BOB.discordId,
				kind: "site-ban",
				link: BOB,
				reason: "scamming",
			},
		]);
		expect(siteReason("scamming")).toBe("Discord: scamming");
		expect(siteReason("")).toBe("Discord: banned in the community Discord");
	});

	test("unlinked Discord users and honeypot bans stay Discord-only", () => {
		const discordBans = new Map([
			[STRANGER, "spam"],
			[BOB.discordId, `${HONEYPOT_PREFIX} wrote in the honeypot channel`],
		]);
		expect(planSync(state({ discordBans }))).toEqual([]);
	});

	test("an imported ban is not imported again", () => {
		const discordBans = new Map([[ALICE.discordId, "raiding"]]);
		const actions = planSync(
			state({ discordBans, discordOrigin: [fromDiscord()] })
		);
		expect(actions).toEqual([]);
	});

	test("a Discord unban lifts only the bans that came from Discord", () => {
		const actions = planSync(
			state({
				discordOrigin: [fromDiscord(), fromDiscord({ banId: "d2" })],
			})
		);
		expect(actions).toEqual([
			{ banIds: ["d1", "d2"], discordId: ALICE.discordId, kind: "site-lift" },
		]);
	});

	test("an empty ban list lifts nothing on the site", () => {
		const actions = planSync(
			state({ discordBans: new Map(), discordOrigin: [fromDiscord()] })
		);
		expect(actions).toEqual([]);
	});

	test("Discord's own ban replaced by ours also lifts the imported ban", () => {
		const discordBans = new Map([[ALICE.discordId, `${SITE_PREFIX}cheating`]]);
		const actions = planSync(
			state({
				discordBans,
				discordOrigin: [fromDiscord()],
				siteBans: [siteBan({ sentTo: [ALICE.discordId] })],
			})
		);
		expect(actions).toEqual([
			{ banIds: ["d1"], discordId: ALICE.discordId, kind: "site-lift" },
		]);
	});

	test("a ban lifted on both sides is noted, so the next one is not undone", () => {
		const lifted = fromDiscord({ active: false });
		expect(planSync(state({ discordOrigin: [lifted] }))).toEqual([
			{ banIds: ["d1"], discordId: ALICE.discordId, kind: "mark-lifted" },
		]);
		const noted = fromDiscord({ active: false, discordLiftedAt: T0 });
		expect(planSync(state({ discordOrigin: [noted] }))).toEqual([]);
		expect(
			planSync(state({ discordBans: new Map(), discordOrigin: [lifted] }))
		).toEqual([]);
	});

	test("lifting the imported ban on the site lifts it on Discord", () => {
		const discordBans = new Map([[ALICE.discordId, "raiding"]]);
		const lifted = fromDiscord({ active: false });
		expect(planSync(state({ discordBans, discordOrigin: [lifted] }))).toEqual([
			{
				banIds: ["d1"],
				discordId: ALICE.discordId,
				kind: "discord-unban",
				why: "site-lifted",
			},
		]);
	});

	test("a new Discord ban after an earlier one was lifted is imported", () => {
		const discordBans = new Map([[ALICE.discordId, "again"]]);
		const old = fromDiscord({ active: false, discordLiftedAt: T0 });
		const [action] = planSync(state({ discordBans, discordOrigin: [old] }));
		expect(action?.kind).toBe("site-ban");
	});
});

describe("loop guard", () => {
	test("our own Discord ban never comes back as a site ban", () => {
		const discordBans = new Map([[BOB.discordId, `${SITE_PREFIX}cheating`]]);
		const sent = siteBan({ sentTo: [BOB.discordId], userId: BOB.userId });
		expect(planSync(state({ discordBans, siteBans: [sent] }))).toEqual([]);
	});
});
