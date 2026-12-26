// pets_tf2 (#1608): a pet that is an item. item-pure.sp has only numbers in it, so this file runs the real plugin
// code as JavaScript: sizes, personalities and the hop of a pet that eats. The pins below keep what must not change
// for the pets of players, and what the server leaves out first. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PET_LITTER_LIMIT } from "../../packages/contracts/src/pets/rest";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) =>
	readFileSync(join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");
const pets = (file: string) => read(`game/server/plugins/pets_tf2/${file}.sp`);

const PLUGIN = read("game/server/plugins/pets_tf2.sp");
const PURE = `${pets("space-pure")}\n${pets("item-pure")}`;
const AGE = pets("age");
const ACCESS = pets("access");
const ANIM = pets("anim");
const CASH = pets("cash");
const CONFIG = pets("config");
const FOOD = pets("food");
const ITEM = pets("item");
const MENUS = pets("menus");
const MOVE = pets("move");
const OWN_MENU = pets("own-menu");
const PET = pets("pet");
const TITLE = pets("title");
const TITLE_MENU = pets("title-menu");

interface Pure {
	Age_Date: (days: number) => number;
	Age_Years: (born: number, today: number) => number;
	Effect_High: (height: number, ground: number) => number;
	Item_Baby: (size: number, least: number) => number;
	Item_Hop: (seconds: number) => number;
	Item_Size: (percent: number, least: number, most: number) => number;
	Mood_Back: (mood: number, grow: number) => number;
	Mood_Face: (mood: number) => number;
	Mood_Rest: (mood: number) => number;
	Mood_Start: (mood: number) => number;
	Space_Start: (grow: number) => number;
	Space_StartFar: (grow: number) => number;
	Space_Stop: (grow: number) => number;
	Title_High: (top: number, size: number) => number;
	Title_Light: (red: number, green: number, blue: number) => number;
	Title_Lighter: (part: number) => number;
	Title_Text: (top: number, size: number) => number;
	Wait_Left: (until: number, now: number, unit: number) => number;
}

const COMMENT = /\/\*[\s\S]*?\*\/|\/\/.*$/gm;
const DEFINE = /^#define (\w+)\s+(\S+)\s*$/gm;
const HEAD = /^stock \w+ (\w+)\((.*)\)$/gm;
const PARAM_TYPE = /(?:const )?(?:float|int|bool) (\w+)(?:\[\d\])?/g;
const ARRAY = /\bfloat (\w+)\[(\d)\];/g;
const LOCAL = /\b(?:float|int|bool) (?=\w+ =)/g;
const QUOTED = /"\w+"/g;
const MATH = `const SquareRoot = Math.sqrt, FloatAbs = Math.abs, Cosine = Math.cos,
	Sine = Math.sin, RoundToFloor = Math.floor, ArcTangent2 = Math.atan2, float = (x) => x;`;

/** The SourcePawn files as JavaScript: only their declarations are written another way (pets-space.test.ts). */
function load(): Pure {
	const names: string[] = [];
	const code = PURE.replace(COMMENT, "")
		.replace(DEFINE, "const $1 = $2;")
		.replace(HEAD, (_, name: string, params: string) => {
			names.push(name);
			return `function ${name}(${params.replace(PARAM_TYPE, "$1")})`;
		})
		.replace(ARRAY, "const $1 = new Array($2).fill(0);")
		.replace(LOCAL, "let ");
	return new Function(`${MATH}\n${code}\nreturn { ${names.join(", ")} };`)();
}

const pure = load();
const MOODS = ["calm", "playful", "shy", "brave", "lazy", "curious"];
const SIDE = 60; // MOVE_SIDE
const BEHIND = 30; // MOVE_BEHIND
const NORMAL = 67; // SPACE_NORMAL

const PET_BLOCK = /\n\t"(\d+)"\s*\n\t\{(.*?)\n\t\}/gs;
const KEY_VALUE = /\n\t\t"(\w+)"\s+"([^"]*)"/g;
const PETS = [
	...read("game/tf/addons/sourcemod/configs/pets.cfg").matchAll(PET_BLOCK),
].map(([, number, block]) => ({
	keys: new Map(
		[...(block ?? "").matchAll(KEY_VALUE)].map(
			([, key, value]) => [key ?? "", value ?? ""] as const
		)
	),
	number: Number(number),
}));
const NAME = /^\w+$/;
const MONEY = /m_nCurrency|AddCurrency|SetEntProp\(/;

/** The body of a SourcePawn function, from its signature to the closing brace. */
const body = (source: string, signature: string): string => {
	const start = source.indexOf(`\n${signature}\n{`);
	if (start === -1) {
		throw new Error(`${signature} not found`);
	}
	return source.slice(start, source.indexOf("\n}", start));
};

describe("the size of a pet item", () => {
	test("is a percent of its species, inside the limits of the species", () => {
		expect(pure.Item_Size(100, 80, 125)).toBe(1);
		expect(pure.Item_Size(95, 80, 125)).toBeCloseTo(0.95);
		expect(pure.Item_Size(10, 80, 125)).toBeCloseTo(0.8);
		expect(pure.Item_Size(900, 80, 125)).toBeCloseTo(1.25);
		expect(pure.Item_Size(125, 80, 100)).toBe(1);
	});

	test("is the normal one when the value is missing", () => {
		expect(pure.Item_Size(0, 80, 125)).toBe(1);
		expect(pure.Item_Size(-5, 80, 125)).toBe(1);
	});
});

describe("gender, age and birthday (#2017)", () => {
	const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

	test("a baby is a fifth smaller, but not under the limit of its species", () => {
		expect(pure.Item_Baby(1.25, 80)).toBeCloseTo(1);
		expect(pure.Item_Baby(1, 80)).toBeCloseTo(0.8);
		expect(pure.Item_Baby(0.85, 80)).toBeCloseTo(0.8);
		expect(pure.Item_Baby(1, 100)).toBe(1);
	});

	test("the dates are those of the calendar", () => {
		for (let days = 0; days < 40_000; days += 1) {
			const date = new Date(days * 86_400_000).toISOString().slice(0, 10);
			if (pure.Age_Date(days) !== Number(date.replaceAll("-", ""))) {
				throw new Error(`${date} is ${pure.Age_Date(days)}`);
			}
		}
	});

	test("a year is full on the birthday, not a day before", () => {
		const born = day("2026-12-26");
		expect(pure.Age_Years(born, born)).toBe(0);
		expect(pure.Age_Years(born, day("2027-12-25"))).toBe(0);
		expect(pure.Age_Years(born, day("2027-12-26"))).toBe(1);
		expect(pure.Age_Years(born, day("2029-01-01"))).toBe(2);
	});

	test("the plugin shows what the website decides and rolls nothing itself", () => {
		for (const field of ["gender", "born", "grownAt", "birthday"]) {
			expect(AGE).toContain(`ITEM_PET ... "${field}"`);
		}
		expect(AGE).not.toContain("Random");
	});

	test("a baby grows up while its owner plays", () => {
		expect(body(PLUGIN, "public Action Timer_Missing(Handle timer)")).toContain(
			"Age_Grow(i);"
		);
	});

	test("confetti is not for players who hide effects", () => {
		const party = body(AGE, "void Age_Party(int client, const float pos[3])");
		expect(party).toContain("!LowPerf_Is(i)");
		expect(party).toContain("!LowPerf_NoEffects(i)");
	});
});

describe("litters, rest and the egg (#2017)", () => {
	test("a begun hour counts whole, and a time that is over is nothing", () => {
		expect(pure.Wait_Left(0, 1000, 60)).toBe(0);
		expect(pure.Wait_Left(1000, 1000, 60)).toBe(0);
		expect(pure.Wait_Left(1001, 1000, 60)).toBe(1);
		expect(pure.Wait_Left(1060, 1000, 60)).toBe(1);
		expect(pure.Wait_Left(1061, 1000, 60)).toBe(2);
		expect(pure.Wait_Left(1000 + 5 * 3600, 1000, 3600)).toBe(5);
	});

	test("the list reads what the website says and knows its limit", () => {
		for (const field of ["litters", "restsUntil"]) {
			expect(OWN_MENU).toContain(`pet.HasKey("${field}")`);
		}
		expect(OWN_MENU).toContain('root.HasKey("eggReadyAt")');
		expect(OWN_MENU).toMatch(
			new RegExp(`#define LITTERS_MAX\\s+${PET_LITTER_LIMIT}\\b`)
		);
	});

	test("a pet is as many days old as on the website: days of the calendar", () => {
		expect(AGE).toContain("today = GetTime() / DAY, days = today - from");
	});
});

describe("personalities", () => {
	test("the plugin's words are in the order of the numbers", () => {
		expect(ITEM).toContain(
			`g_MoodWord[][] = { ${MOODS.map((mood) => `"${mood}"`).join(", ")} };`
		);
		for (const [number, mood] of MOODS.entries()) {
			expect(PURE).toContain(`#define MOOD_${mood.toUpperCase()} ${number}\n`);
		}
	});

	test("calm is how every pet always was", () => {
		expect(pure.Mood_Rest(0)).toBe(1);
		expect(pure.Mood_Start(0)).toBe(1);
		expect(pure.Mood_Face(0)).toBe(1);
		expect(pure.Mood_Back(0, 1)).toBe(0);
		expect(pure.Mood_Back(0, 14)).toBe(0);
	});

	// 1 = every pet that fits in the normal place, 14 = Seal (Mega)
	for (const grow of [1, 1.5, 3, 6, 14]) {
		test(`each one comes to rest beside its owner at ${grow} times the distance`, () => {
			for (const mood of MOODS.keys()) {
				const back = BEHIND * grow + pure.Mood_Back(mood, grow);
				const rest = Math.hypot(SIDE * grow, back);
				const patience = pure.Mood_Start(mood);
				const most = NORMAL * grow;
				const starts = most + (pure.Space_StartFar(grow) - most) * patience;
				// It stops before the distance at which it would start again, or it would never stand still.
				expect(rest + pure.Space_Stop(grow)).toBeLessThan(starts);
				expect(pure.Space_Stop(grow)).toBeLessThan(
					pure.Space_Start(grow) * patience
				);
				// And no nearer than a calm one: that distance is what keeps it out of its owner (#1861).
				expect(rest).toBeGreaterThanOrEqual(
					Math.hypot(SIDE, BEHIND) * grow - 0.01
				);
			}
		});
	}

	test("the flying pets use these numbers", () => {
		expect(MOVE).toContain("Mood_Back(mood, grow)");
		expect(MOVE).toContain("Mood_Start(mood)");
	});
});

describe("eating", () => {
	test("the hop begins and ends on the ground and never goes below it", () => {
		expect(pure.Item_Hop(0)).toBe(0);
		expect(pure.Item_Hop(1.21)).toBe(0);
		expect(pure.Item_Hop(60)).toBe(0);
		expect(pure.Item_Hop(0.2)).toBeCloseTo(8, 1);
		for (let tick = 0; tick < 100; tick += 1) {
			const high = pure.Item_Hop(tick * 0.015);
			expect(high).toBeGreaterThanOrEqual(0);
			expect(high).toBeLessThanOrEqual(8);
		}
	});

	test("the settings of a species are readable for the plugin", () => {
		for (const key of ["anim_eat", "size_min", "size_max"]) {
			expect(CONFIG).toContain(`"${key}"`);
			expect(PETS.some((pet) => pet.keys.has(key))).toBe(true);
		}
		for (const { keys } of PETS) {
			expect(keys.get("anim_eat") ?? "none").toMatch(NAME);
			const least = Number(keys.get("size_min") ?? 80);
			const most = Number(keys.get("size_max") ?? 125);
			expect(least).toBeGreaterThanOrEqual(80);
			expect(least).toBeLessThanOrEqual(100);
			expect(most).toBeGreaterThanOrEqual(100);
			expect(most).toBeLessThanOrEqual(125);
		}
	});

	test("the names of the eating animations are checked against the models with the others", () => {
		expect(ANIM).toContain(".animEat");
	});
});

describe("the Pet slot", () => {
	test("wins over the staff pet saved in !pets, and an empty one changes nothing", () => {
		expect(ITEM).toContain('#define ITEM_SLOT "loadout.slots.pet"');
		expect(ITEM).toContain('#define ITEM_PET  "loadout.slots.pet.pet."');
		const own = body(PLUGIN, "int OwnPet(int client)");
		expect(own.indexOf("Item_Filled(client)")).toBeGreaterThan(-1);
		expect(own.indexOf("Item_Filled(client)")).toBeLessThan(
			own.indexOf("g_Type[client]")
		);
		expect(body(ACCESS, "int LockedPet(int client)")).toContain(
			"!Item_Filled(client)"
		);
	});

	test("never writes the saved choice", () => {
		for (const file of [ITEM, FOOD, CASH]) {
			expect(file).not.toContain(".Set(");
			expect(file).not.toContain("g_Type[client] =");
		}
	});

	test("food and names show up only for a player with a pet item", () => {
		const main = body(MENUS, "void ShowMain(int client)");
		expect(main.indexOf("if (!Item_Filled(client))")).toBeGreaterThan(-1);
		expect(main.indexOf("if (!Item_Filled(client))")).toBeLessThan(
			main.indexOf("menu.AddItem(")
		);
		expect(main).toContain(
			'if (g_FoodLive)\n\t{\n\t\tmenu.AddItem("2", "Feed Pet");'
		);
		expect(body(FOOD, "void ShowFeed(int client)")).toContain(
			"if (!Item_Filled(client))"
		);
	});
});

describe("food and names", () => {
	test("are asked for with the names of the contract, and titan-items leaves the answers alone", () => {
		expect(FOOD).toContain('TITAN_EV_ITEMS_PET_FEED "items.pet.feed"');
		expect(FOOD).toContain('TITAN_EV_ITEMS_PET_RENAME "items.pet.rename"');
		expect(FOOD).toContain('TITAN_EV_ITEMS_PET_TITLE "items.pet.title"');
		expect(
			read("game/tf/addons/sourcemod/scripting/titan-items/actions_results.sp")
		).toContain('if (StrContains(type, "items.pet.") == 0)');
	});

	test("are switched on, and one switch turns every request off again", () => {
		expect(FOOD).toContain("bool g_FoodLive = true;");
		const list = body(FOOD, "void ShowFeed(int client)");
		expect(list.indexOf("!g_FoodLive")).toBeGreaterThan(-1);
		expect(list.indexOf("!g_FoodLive")).toBeLessThan(
			list.indexOf("TitanAPI_Get(")
		);
		const send = body(
			FOOD,
			'void Food_Send(int client, const char[] type, const char[] key, const char[] value, const char[] key2 = "", const char[] value2 = "")'
		);
		expect(send.indexOf("if (!g_FoodLive)")).toBeGreaterThan(-1);
		expect(send.indexOf("if (!g_FoodLive)")).toBeLessThan(
			send.indexOf("TitanAPI_EmitEx(")
		);
		expect(FOOD.match(/TitanAPI_(Get|EmitEx)\(/g)).toHaveLength(2);
	});

	test("every refusal of the API has its own words", () => {
		for (const code of [
			"PET_FULL",
			"NOT_OWNED",
			"ITEM_NOT_FOUND",
			"INVALID_NAME",
			"NAME_NOT_ALLOWED",
			"TITLE_NOT_EARNED",
			"NOT_A_PET_TITLE",
			"ITEM_WRAPPED",
		]) {
			expect(FOOD).toContain(`StrEqual(code, "${code}")`);
		}
	});

	test("a name has at most 32 characters and 63 bytes", () => {
		expect(FOOD).toContain("#define PETNAME_CHARS 32");
		expect(FOOD).toContain("#define PETNAME_BYTES 63");
	});

	test("the menu and the log line know every perk of the contract", () => {
		const genes = read("packages/contracts/src/pets/genes.ts");
		const list = genes.slice(genes.indexOf("PET_PERKS = ["));
		const perks = list.slice(0, list.indexOf("]")).match(QUOTED) ?? [];
		expect(perks.length).toBeGreaterThan(0);
		const code = body(ITEM, "static void ReadPerks(int client, PetItem item)");
		for (const perk of perks) {
			expect(code).toContain(perk);
		}
	});

	test("a request is not kept for later: a meal that did not go out costs nothing", () => {
		expect(FOOD).toContain("TitanEmit_Immediate | TitanEmit_FailIfOffline");
	});
});

describe("a title and an Unusual effect (#1949)", () => {
	test("the letters and their place grow with the pet", () => {
		expect(pure.Title_Text(40, 1.25)).toBeCloseTo(
			pure.Title_Text(40, 1) * 1.25
		);
		expect(pure.Title_Text(40, 1)).toBeGreaterThan(pure.Title_Text(10, 1));
		expect(pure.Title_Text(5000, 1)).toBe(14);
		for (const top of [8, 40, 200]) {
			for (const size of [0.8, 1, 1.25]) {
				expect(pure.Title_High(top, size)).toBeGreaterThan(top * size);
			}
		}
	});

	test("an effect is never under the floor", () => {
		expect(pure.Effect_High(30, 0)).toBe(30);
		expect(pure.Effect_High(-20, 0)).toBe(4);
		expect(pure.Effect_High(-20, -50)).toBe(-20);
	});

	test("a dark title gets lighter until it can be read, and stops at white", () => {
		expect(pure.Title_Light(0, 0, 0)).toBe(0);
		expect(pure.Title_Light(255, 255, 255)).toBeCloseTo(1);
		expect(pure.Title_Lighter(255)).toBe(255);
		let part = 0;
		for (let step = 0; step < 8; step += 1) {
			part = pure.Title_Lighter(part);
		}
		expect(part).toBeLessThanOrEqual(255);
		expect(pure.Title_Light(part, part, part)).toBeGreaterThanOrEqual(0.18);
	});

	test("both files are part of the plugin", () => {
		expect(PLUGIN).toContain('#include "pets_tf2/title.sp"');
		expect(PLUGIN).toContain('#include "pets_tf2/title-menu.sp"');
	});

	test("are for a player with a pet item", () => {
		expect(body(TITLE_MENU, "void ShowTitles(int client)")).toContain(
			"if (!Item_Filled(client))"
		);
		expect(body(TITLE, "void Title_Keep(int client)")).toContain(
			"!Item_Filled(client)"
		);
	});

	test("need more room than a pet or a part, and go before them (#909)", () => {
		const keep = body(TITLE, "void Title_Keep(int client)");
		const room = keep.indexOf("2 * ACT_ROOM");
		expect(room).toBeGreaterThan(-1);
		expect(room).toBeLessThan(keep.indexOf("MakeEffect(client, pet);"));
		expect(room).toBeLessThan(keep.indexOf("MakeTitle(client, pet);"));
		expect(PET).toContain("\tTitle_Remove(client);");
	});

	test("a player sees only the nearest, and none with the settings that hide them", () => {
		const seen = body(TITLE, "public Action Timer_Titles(Handle timer)");
		expect(seen).toContain("!LowPerf_Is(viewer)");
		expect(seen).toContain("!LowPerf_NoEffects(viewer)");
		expect(seen).toContain("PetIsHidden(owner)");
		expect(seen).toContain("Unusual_Nearest(far, sees, count, TITLES_NEAR);");
		expect(seen).toContain(
			"Unusual_Nearest(glow, seesGlow, count, EFFECTS_NEAR);"
		);
	});
});

describe("the name of a pet in the menus", () => {
	const title = body(
		ITEM,
		"void Pet_Title(int client, int type, char[] text, int maxlength)"
	);

	test("an Unusual pet is called so in the list and the panel, as on the website (#2124)", () => {
		expect(OWN_MENU).toContain('pet.GetBool("unusual")');
		expect(title).toContain('unusual ? "Unusual " : ""');
		// An Unusual title on a common pet does not make the pet Unusual.
		expect(title).toContain("!g_Item[client].onTitle");
		expect(MENUS).toContain("Pet_Title(client, type, line, sizeof line)");
	});

	test("a pet without a name is a Crow, not Crow the Crow (#2125)", () => {
		expect(title).toContain('named ? " the " : ""');
	});
});

describe("a short server and the cash perk", () => {
	test("effects go first, then the extra parts (#909)", () => {
		const low = body(pets("parts"), "void Acts_DropIfLow()");
		expect(low.indexOf("DropEffects();")).toBeGreaterThan(-1);
		expect(low.indexOf("DropEffects();")).toBeLessThan(
			low.indexOf("Acts_Remove(i);")
		);
	});

	test("the pet brings only money that lies there, in MvM, to a player who is not AFK", () => {
		expect(CASH).toContain("if (!g_MvM)");
		expect(CASH).toContain("!TitanAfk_Is(i)");
		expect(CASH).toContain('"m_bDistributed"');
		expect(CASH).not.toContain("CreateEntityByName");
		expect(CASH).not.toMatch(MONEY);
	});
});
