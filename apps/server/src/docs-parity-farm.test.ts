// The Titan Farm docs page quotes the farm's rules: every number on it is
// compared with the catalogue the server enforces (docs/CONVENTIONS.md
// "Runtime testing"). Pure: no database. Kept apart from docs-parity.test.ts,
// which is at its line budget.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play";
import { FARM_BUILDINGS } from "@hype/contracts/farm-buildings";
import {
	FARM_CROPS,
	FARM_DRIP_SECONDS,
	FARM_RULES,
	FARM_STAGE_AT,
	FARM_STAGES,
	FARM_WATER_AMOUNTS,
} from "@hype/contracts/farm-catalog";
import {
	DEFENCE,
	DEFENCE_CROP_IDS,
	DEFENCE_CROPS,
	DEFENCE_GOALS,
	DEFENCE_LIMITS,
	DEFENCE_ROBOTS,
	DEFENCE_TWISTS,
} from "@hype/contracts/farm-defence-rules";
import { GUILD_CROPS, GUILD_LAND } from "@hype/contracts/farm-guild-land-rules";
import {
	FARM_IDLE_BOOST,
	FARM_IDLE_BOOSTERS,
	FARM_IDLE_CROPS,
	FARM_IDLE_DAY,
} from "@hype/contracts/farm-idle";
import {
	FARM_LAND_PRICES,
	FARM_MAX_BEDS,
	FARM_SOILS,
} from "@hype/contracts/farm-land";
import { RAID } from "@hype/contracts/farm-raid-rules";

import { STARTER_SEEDS } from "./services/farm/plot";

const page = readFileSync(
	join(import.meta.dir, "../../fumadocs/content/docs/casino/titan-farm.mdx"),
	"utf8"
);
/** The rotating chat tips of the game servers. */
const tips = readFileSync(
	join(
		import.meta.dir,
		"../../../game/tf/addons/sourcemod/scripting/titan-chat/tips_data.sp"
	),
	"utf8"
);
const usd = (cents: number) =>
	`$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
const pct = (permille: number) => `${permille / 10}%`;

describe("Titan Farm docs quote the farm's rules", () => {
	const perMinute = 60 / FARM_DRIP_SECONDS;

	test("drips: 2 a minute up to 100, full in 50 minutes, bonus up to 150", () => {
		expect(page).toContain(
			`**${perMinute} drips every minute**, up to\n**${FARM_RULES.regenCap} drips**`
		);
		expect(page).toContain(
			`full after **${FARM_RULES.regenCap / perMinute} minutes**`
		);
		expect(page).toContain(`stops filling at ${FARM_RULES.regenCap}.`);
		expect(page).toContain(
			`above ${FARM_RULES.regenCap}, up to\n**${FARM_RULES.bonusCap} drips**`
		);
	});

	test("beds: five crops at the same time", () => {
		expect(page).toContain(`**${FARM_RULES.cropBeds} beds**`);
		expect(page).toContain(`**${FARM_RULES.cropBeds} crops at the same time**`);
	});

	test("land and soil: every price and what it does", () => {
		expect(page).toContain(`up to **${FARM_MAX_BEDS} beds**`);
		FARM_LAND_PRICES.forEach((price, i) => {
			expect(page).toContain(
				`| ${FARM_RULES.cropBeds + 1 + i} | ${usd(price)} |`
			);
		});
		for (const soil of FARM_SOILS.slice(1)) {
			expect(page).toContain(
				`| ${soil.name} | ${soil.lessWater}% | ${usd(soil.priceCents)} |`
			);
		}
	});

	test("idle pay: every crop, the boosts and the day's limit", () => {
		for (const { id, name } of FARM_CROPS) {
			const { cents, xp } = FARM_IDLE_CROPS[id];
			expect(page).toContain(`| ${name} | ${usd(cents)} | ${xp} |`);
		}
		expect(FARM_IDLE_BOOSTERS).toEqual({ cents: "pumpkin", xp: "cabbage" });
		expect(page).toContain(`gives **${FARM_IDLE_BOOST}%** more credits`);
		expect(page).toContain(`gives **${FARM_IDLE_BOOST}%** more XP`);
		expect(page).toContain(
			`up to **${usd(FARM_IDLE_DAY.cents)}** and
**${FARM_IDLE_DAY.xp} XP** per day (UTC)`
		);
	});

	test("buildings: every price and boost, and what all of them add", () => {
		for (const { boost, name, priceCents } of FARM_BUILDINGS) {
			expect(page).toContain(
				`| ${name} | ${usd(priceCents)} | ${boost.cents}% | ${boost.xp}% |`
			);
		}
		const all = (key: "cents" | "xp") =>
			FARM_BUILDINGS.reduce((sum, { boost }) => sum + boost[key], 0);
		expect([all("cents"), all("xp")]).toEqual([100, 100]);
		expect(page).toContain("with all four, ripe crops earn twice as\nmuch");
	});

	test("the chat tip in game says the same", () => {
		expect(tips).toContain(
			`Grow ${FARM_RULES.cropBeds} crops at a time with ${perMinute} drips a minute, up to ${FARM_RULES.regenCap}.`
		);
	});

	test("stages and watering choices", () => {
		FARM_STAGES.forEach((name, i) => {
			expect(page).toContain(
				`| ${name} | ${Math.round((FARM_STAGE_AT[i] ?? 0) * 100)}% |`
			);
		});
		expect(FARM_WATER_AMOUNTS).toEqual([1, 10, "all"]);
		expect(page).toContain("with **1**, **10** or **all**");
	});

	test("the crop table", () => {
		for (const c of FARM_CROPS) {
			expect(page).toContain(
				`| ${c.name} | ${c.water} | ${usd(c.creditsCents)} | ${c.xp} | ${usd(c.priceCents)} | ${pct(c.itemPermille)} |`
			);
		}
		expect(page).toContain(`**${FARM_RULES.seedBackPercent}%** chance`);
		expect(page).toContain(
			`**${100 - FARM_RULES.expPackPercent}%** of these items are cosmetics\nand **${FARM_RULES.expPackPercent}%** are EXP packs`
		);
	});

	test("seeds: starter, play-time finds, check-in, shop", () => {
		expect(STARTER_SEEDS).toEqual({ squash: 1 });
		expect(page).toContain("starts with one Sentry Squash seed");
		expect<number>(FARM_RULES.playRollSeconds).toBe(30 * 60);
		expect(page).toContain("every **30 minutes** of play");
		expect(FARM_RULES.playFindOdds).toBe(2);
		expect(page).toContain("**1 in 2**");
		expect(page).toContain(
			`up to **${FARM_RULES.playFindsPerDay} found seeds a day**`
		);
		expect(page).toContain(
			`**${FARM_RULES.checkInDrips} bonus drips** and **${FARM_RULES.checkInSeeds} seed**`
		);
	});

	test("Farm defence: the crops, the levels and the barn", () => {
		expect(page).toContain(`down **${DEFENCE.lanes}\nlanes** to your barn`);
		expect(page).toContain(`You start with\n**${DEFENCE.startScrap} scrap**`);
		for (const id of DEFENCE_CROP_IDS) {
			const { blurb, name, price } = DEFENCE_CROPS[id];
			expect(page).toContain(`| ${name} | ${price} | ${blurb} |`);
		}
		expect(page).toContain(`up to\nlevel **${DEFENCE.maxLevel}**`);
		expect(page).toContain(
			`you have **${DEFENCE.breakTicks / DEFENCE.ticksPerSecond}\nseconds**`
		);
		expect(page).toContain(`The barn falls after **${DEFENCE.barn}** hits`);
		expect(page).toContain(
			`gets there counts for **${DEFENCE_ROBOTS.giant.barn}**`
		);
		expect(page).toContain(`hold wave **${DEFENCE.maxWaves}**`);
		expect<number>(DEFENCE_LIMITS.runTtlMs).toBe(2 * 60 * 60_000);
		expect(page).toContain("finished within two hours");
	});

	test("Farm defence: the twists, the goals and the XP", () => {
		expect(DEFENCE_TWISTS).toHaveLength(5);
		for (const { name, text } of DEFENCE_TWISTS) {
			expect(page).toContain(`| ${name} | ${text} |`);
		}
		for (const { creditsCents, seeds, waves } of DEFENCE_GOALS) {
			expect(page).toContain(`| ${waves} | ${usd(creditsCents)} | ${seeds} |`);
		}
		const { actions, dailyXp } = ARCADE_PLAY_RULES.farm;
		expect(page).toContain(
			`also pays **${actions.wave}\nXP**, up to **${dailyXp} XP** a day`
		);
	});

	test("the weekly limit", () => {
		expect(page).toContain(
			`at most **$${FARM_RULES.weeklyCapCents / 100}** in farm credits per week`
		);
		expect(page).toContain("Monday at\n00:00 UTC");
	});

	test("friends", () => {
		expect(page).toContain(
			`followed each other for **${FARM_RULES.friendMinAgeDays} days**`
		);
		expect(page).toContain(
			`**up to ${FARM_RULES.friendWaterMax}** of your own drips`
		);
		expect(page).toContain(
			`**${FARM_RULES.friendThanksDrips} bonus drips** back`
		);
		expect(page).toContain(`at most **${FARM_RULES.friendsPerDay} friends**`);
	});

	test("guild land: the plots, the prices and what each crop pays", () => {
		expect(page).toContain(`**${GUILD_LAND.plots} plots** in the farm world`);
		expect(page).toContain(`pays **${usd(GUILD_LAND.priceCents)}** from`);
		expect(GUILD_LAND.upkeepDays).toBe(7);
		expect(page).toContain(`needs **${usd(GUILD_LAND.upkeepCents)} a week**`);
		expect(page).toContain(`up to **${GUILD_LAND.maxWeeksAhead} weeks**`);
		expect(page).toContain(`told **${GUILD_LAND.reminderDays} days** before`);
		expect(page).toContain(`**${GUILD_LAND.xpPerDrip} XP** for every drip`);
		for (const { centsPer100Drips, name, water } of GUILD_CROPS) {
			expect(page).toContain(
				`| ${name} | ${water.toLocaleString("en-US")} | ${usd(centsPer100Drips)} |`
			);
		}
	});

	test("robot raids: the rows, the goal, the reward and the damage", () => {
		expect(page).toContain(`**${RAID.plotsPerRow} neighbours**`);
		expect(page).toContain(`hold **${RAID.goalPerGuild} waves** for every`);
		expect(page).toContain(`**${RAID.minWaves} waves** in one run`);
		expect(page).toContain(
			`gets **${usd(RAID.rewardCents)}** and **${RAID.rewardSeeds} seed**`
		);
		expect(page).toContain(`loses **${RAID.damagePercent}%** of its`);
	});

	test("no em dashes on the page", () => {
		expect(page).not.toContain("—");
	});
});
