// The one-time change of "Game details" on the bot's Steam profile (#1332).
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { loadConfig } from "../src/config";
import { GameDetails, type Privacy } from "../src/game-details";
import { TOKEN_ONLY } from "./env-fixtures";
import { makeBot } from "./fake-steam-bot";
import { captureLogger } from "./fixtures";

const START: Privacy = {
	PrivacyFriendsList: 3,
	PrivacyInventory: 3,
	PrivacyInventoryGifts: 1,
	PrivacyOwnedGames: 2,
	PrivacyPlaytime: 1,
	PrivacyProfile: 3,
};

/** Steam's edit page and its save call. */
class FakeProfile {
	privacy: Privacy = { ...START };
	reads: string[] = [];
	saves: unknown[] = [];
	refuse: string | null = null;
	status = 200;
	/** A setting Steam changes along with ours. */
	alsoChanges: Privacy = {};

	httpRequestGet(
		uri: string,
		cb: (err: Error | null, res: { statusCode: number }, body: string) => void
	) {
		this.reads.push(uri);
		const data = JSON.stringify({
			Privacy: { eCommentPermission: 1, PrivacySettings: this.privacy },
			strPersonaName: `A & "B"`,
		})
			.replaceAll("&", "&amp;")
			.replaceAll('"', "&quot;");
		cb(
			null,
			{ statusCode: this.status },
			`<div id="profile_edit_config" data-token="s3cret" data-profile-edit="${data}"></div>`
		);
	}

	profileSettings(
		settings: { gameDetails: number },
		cb: (err: Error | null) => void
	) {
		this.saves.push(settings);
		if (this.refuse) {
			cb(new Error(this.refuse));
			return;
		}
		this.privacy = {
			...this.privacy,
			...this.alsoChanges,
			PrivacyOwnedGames: settings.gameDetails,
		};
		cb(null);
	}
}

function setup(env: Record<string, string> = {}) {
	const steam = new FakeProfile();
	const { lines, logger, raw } = captureLogger();
	const { config } = loadConfig({
		...TOKEN_ONLY,
		DATA_DIR: mkdtempSync(join(tmpdir(), "game-details-")),
		GAME_DETAILS_PUBLIC: "true",
		...env,
	});
	const start = () =>
		new GameDetails({ community: steam, config, log: logger });
	const said = () => lines.map((l) => l.msg);
	return { config, lines, raw, said, start, steam };
}

describe("game details", () => {
	test("only that setting becomes public, once, also after a restart", async () => {
		const { config, lines, raw, said, start, steam } = setup();
		const first = start();
		await first.apply();
		await first.apply();
		await start().apply();
		expect(steam.saves).toEqual([{ gameDetails: 3 }]);
		expect(steam.privacy).toEqual({ ...START, PrivacyOwnedGames: 3 });
		expect(new Set(steam.reads)).toEqual(
			new Set([
				`https://steamcommunity.com/profiles/${config.BOT_STEAM_ID}/edit/settings`,
			])
		);
		expect(said()).toEqual(["game details set to public"]);
		expect(lines[0]).toMatchObject({
			after: { ...START, PrivacyOwnedGames: 3, comments: 1 },
			before: { ...START, comments: 1 },
		});
		expect(raw.join("")).not.toContain("s3cret");
	});

	test("nothing is read or changed while the switch is off", async () => {
		const { start, steam } = setup({ GAME_DETAILS_PUBLIC: "false" });
		await start().apply();
		expect(steam.reads).toEqual([]);
		expect(steam.saves).toEqual([]);
	});

	test("already public: nothing is changed", async () => {
		const { said, start, steam } = setup();
		steam.privacy.PrivacyOwnedGames = 3;
		await start().apply();
		expect(steam.saves).toEqual([]);
		expect(said()).toEqual(["game details are public already"]);
	});

	test("a refusal is logged with Steam's words and never asked again", async () => {
		const { lines, said, start, steam } = setup();
		steam.refuse = "Error 15";
		await start().apply();
		await start().apply();
		expect(steam.saves).toHaveLength(1);
		expect(said()).toEqual(["game details not confirmed as public"]);
		expect(lines[0]?.reason).toBe("Error 15");
	});

	test("an unread page changes nothing and is tried with the next session", async () => {
		const { said, start, steam } = setup();
		const details = start();
		steam.status = 503;
		await details.apply();
		expect(steam.saves).toEqual([]);
		steam.status = 200;
		await details.apply();
		expect(steam.saves).toHaveLength(1);
		expect(said()).toEqual([
			"privacy settings not read",
			"game details set to public",
		]);
	});

	test("another setting that moved is an error", async () => {
		const { lines, said, start, steam } = setup();
		steam.alsoChanges = { PrivacyInventory: 1 };
		await start().apply();
		expect(said()).toEqual(["privacy settings are not as expected"]);
		expect(lines[0]?.changed).toEqual(["PrivacyInventory"]);
	});

	test("the bot applies it with its own web session", () => {
		const { bot, client, community } = makeBot({ GAME_DETAILS_PUBLIC: "true" });
		const steam = new FakeProfile();
		Object.assign(community, {
			httpRequestGet: steam.httpRequestGet.bind(steam),
			profileSettings: steam.profileSettings.bind(steam),
		});
		bot.start();
		expect(steam.reads).toHaveLength(0);
		client.emit("webSession", "sid", ["sessionid=abcdef0123456789"]);
		expect(steam.reads).toHaveLength(1);
		expect(client.logOns).toHaveLength(1);
	});
});
