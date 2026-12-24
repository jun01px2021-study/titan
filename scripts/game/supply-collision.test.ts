// Supply prop collision (titan-supply, #925): every supply model has one row in
// globals.sp (model, scale, shape at scale 1). The visible prop gets one solid
// box per box of the shape × scale; an invisible native-size carrier does the
// physics. These pins keep each holiday's set complete and the carrier inside
// every shape, so players and shots meet the visible model first. Whether a
// shape follows its model is checked against the model itself on a real server:
// game/tests/supply-shape.sh. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FAUCET_TIERS } from "../../packages/game-contract/src";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
// A shot on the box hands its damage to the visible prop, then stops there.
const SHOT_DAMAGE_PASSED_ON =
	/SDKHooks_TakeDamage\(visible, [^;]*, left, [^;]*, false\);\n\t\t}\n\t}\n\treturn Plugin_Handled;/;

const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

const globals = read("titan-supply/globals.sp");
const physics =
	read("titan-supply/shotbox.sp") + read("titan-supply/physics.sp");
const define = (name: string, source = globals) => {
	const match = source.match(new RegExp(`#define ${name} (-?[0-9.]+)`));
	expect(match).not.toBeNull();
	return Number(match?.[1]);
};

type Box = number[]; // min x y z, max x y z
interface Row {
	boxes: Box[];
	lootTime?: number; // faucets only
	maxs: number[];
	mins: number[];
	model: string;
	scale: number;
	slot: string;
}
const ROW =
	/Supply_Row\((g_\w+(?:\[\w+\])?),\s*"([^"]*)",\s*"([^"]*)",\s*([^)]*?)(?:,\s*([\d.]+))?\);/g;
const COMMENT = /\/\/[^\n]*/g;
const STRING = /"([^"]*)"/g;
const SPACES = /\s+/;
/** The text of a shape: a SHAPE_ name, or one or more strings joined with "...". */
const shapeText = (source: string) => {
	const name = source.trim();
	const text = name.startsWith("SHAPE_")
		? (globals.match(new RegExp(`#define ${name} (".*")`))?.[1] ?? "")
		: source;
	return [...text.matchAll(STRING)].map((m) => m[1]).join("");
};
/** The boxes of a shape, as Supply_Part makes them. */
const shapeBoxes = (text: string): Box[] =>
	text
		.split(";")
		.filter((part) => part.trim() !== "")
		.flatMap((part) => {
			const n = part.trim().split(SPACES).map(Number);
			if (n.length === 6) {
				return [n];
			}
			expect([3, 5]).toContain(n.length);
			const [radius, bottom, top, x = 0, y = 0] = n;
			const long = radius * define("SUPPLY_ROUND_LONG");
			const short = radius * define("SUPPLY_ROUND_SHORT");
			return [
				[x - long, y - short, bottom, x + long, y + short, top],
				[x - short, y - long, bottom, x + short, y + long, top],
			];
		});
const rows: Row[] = [...globals.replaceAll(COMMENT, "").matchAll(ROW)].map(
	(m) => {
		const boxes = shapeBoxes(shapeText(m[4]));
		return {
			slot: m[1],
			model: m[2],
			scale: Number(m[3]),
			boxes,
			lootTime: m[5] === undefined ? undefined : Number(m[5]),
			mins: [0, 1, 2].map((k) => Math.min(...boxes.map((box) => box[k]))),
			maxs: [3, 4, 5].map((k) => Math.max(...boxes.map((box) => box[k]))),
		};
	}
);
const MODEL_PATH = /^models\/.+\.mdl$/;
const OLD_OFFSETS = /g_flSupplyDropOffset|g_flFaucetOffset|MDLSIZE_VAULT/;
const OWN_PHYSICS = /CreateEntityByName\("prop_(physics|dynamic)/;
const CARRIER_SCALE = /DispatchKeyValue\(carrier, "modelscale"/;
const row = (slot: string) => {
	const found = rows.filter((r) => r.slot === slot);
	expect(found.length).toBe(1);
	return found[0];
};

const HOLIDAYS = [
	"HOLIDAY_NONE",
	"HOLIDAY_APRILFOOLS",
	"HOLIDAY_BIRTHDAY",
	"HOLIDAY_HALLOWEEN",
	"HOLIDAY_CHRISTMAS",
];
const FAUCETS = Array.from({ length: 8 }, (_, i) => `g_Faucet[${i}]`);
const CONTAINERS = [
	"g_Container[CONTAINER_TRASHBAG]",
	"g_Container[CONTAINER_CARDBOARDBOX]",
];
const CARRIED = [
	...HOLIDAYS.map((h) => `g_SupplyDrop[${h}]`),
	...HOLIDAYS.map((h) => `g_SupplyChest[${h}]`),
	"g_Vault",
	...FAUCETS,
	...CONTAINERS,
];

describe("supply model tables in titan-supply/globals.sp", () => {
	test("each holiday has a drop, a chest and a gem row; the vault, 8 faucet tiers and 2 containers have one", () => {
		for (const h of HOLIDAYS) {
			row(`g_SupplyDrop[${h}]`);
			row(`g_SupplyChest[${h}]`);
			row(`g_GemHoliday[${h}]`);
		}
		row("g_Vault");
		for (const f of [...FAUCETS, ...CONTAINERS]) {
			row(f);
		}
		expect(globals).toContain("Supply_Tables();");
	});

	test("a faucet row has the loot time of its tier in the contract, other rows have none", () => {
		expect(FAUCETS.map((f) => row(f).lootTime)).toEqual(
			FAUCET_TIERS.map((tier) => tier.lootSeconds)
		);
		for (const r of rows.filter((other) => !FAUCETS.includes(other.slot))) {
			expect(r.lootTime).toBeUndefined();
		}
		expect(read("titan-supply/faucet.sp")).toContain("g_Faucet[tier].lootTime");
	});

	test("rows have a model, a positive scale and whole boxes, no more than a prop can have", () => {
		for (const r of rows) {
			expect(Number.isFinite(r.scale) && r.scale > 0).toBe(true);
			if (r.slot === "g_GemHoliday[HOLIDAY_NONE]") {
				continue; // plain gems: own model list and box
			}
			expect(r.model).toMatch(MODEL_PATH);
			expect(r.boxes.length).toBeGreaterThan(0);
			expect(r.boxes.length).toBeLessThanOrEqual(define("SUPPLY_PARTS"));
			for (const box of r.boxes) {
				expect(box.every(Number.isFinite)).toBe(true);
				for (const k of [0, 1, 2]) {
					expect(box[k]).toBeLessThan(box[k + 3]);
				}
			}
		}
	});

	test("the boxes of a shape stand on each other, without a gap to slip into", () => {
		for (const r of rows) {
			const layers = [...r.boxes].sort((a, b) => a[2] - b[2]);
			for (const [i, box] of layers.entries()) {
				const below = layers.slice(0, i).map((other) => other[5]);
				expect(box[2]).toBeLessThanOrEqual(Math.max(r.mins[2], ...below));
			}
		}
	});

	test("the Christmas tree is a trunk under branches that narrow to the top", () => {
		const [trunk, ...branches] = row("g_SupplyDrop[HOLIDAY_CHRISTMAS]").boxes;
		const width = (box: Box) => Math.max(box[3] - box[0], box[4] - box[1]);
		expect(width(trunk)).toBeLessThan(width(branches[0]) / 3);
		expect(branches.length).toBeGreaterThanOrEqual(8);
		for (const [i, box] of branches.entries()) {
			const lower = branches.filter((other) => other[2] < box[2]);
			for (const other of lower) {
				expect(width(box)).toBeLessThan(width(other));
			}
			expect(box[2]).toBeGreaterThanOrEqual(i === 0 ? trunk[5] : 0);
		}
	});

	test("the carrier lies inside the bounds of every carried shape, so players and shots meet the visible model first", () => {
		const half = define("SUPPLY_CARRIER_HALF");
		const height = define("SUPPLY_CARRIER_HEIGHT");
		for (const slot of CARRIED) {
			const r = row(slot);
			for (const k of [0, 1]) {
				expect(-r.mins[k] * r.scale).toBeGreaterThan(half);
				expect(r.maxs[k] * r.scale).toBeGreaterThan(half);
			}
			expect((r.maxs[2] - r.mins[2]) * r.scale).toBeGreaterThan(height);
		}
	});

	test("no supply prop uses the old offsets or its own scaled physics", () => {
		const supply = [
			"supplydrop.sp",
			"supplychest.sp",
			"vault.sp",
			"faucet.sp",
			"containers.sp",
		].map((f) => read(`titan-supply/${f}`));
		expect(globals).not.toMatch(OLD_OFFSETS);
		for (const src of supply) {
			expect(src).toContain("Supply_CreateCarrier(");
			expect(src).toContain("Supply_CreateVisible(");
			expect(src).not.toMatch(OWN_PHYSICS);
		}
	});

	test("the visible prop knows the row's bounds and the carrier collides with the world only", () => {
		expect(physics).toContain(
			'DispatchKeyValue(carrier, "model", MDL_SUPPLY_CARRIER);'
		);
		expect(physics).not.toMatch(CARRIER_SCALE);
		expect(physics).toContain(
			"SetEntityCollisionGroup(carrier, SUPPLY_COLLISION_DEBRIS);"
		);
		expect(physics).toContain("Supply_SetCollisionBox(visible, row, ang[1]);");
		expect(physics).toContain(
			'SetEntProp(entity, Prop_Send, "m_nSolidType", SUPPLY_SOLID_BBOX);'
		);
		// SOLID_OBB_YAW boxes let swept player hulls through: players walked
		// straight through the Christmas tree on a live server with it.
		expect(physics).not.toContain("SOLID_OBB_YAW 4");
		expect(physics).toContain("Supply_YawBox(mins, maxs, yaw);");
	});

	test("supply props spawn square to the world, so the box matches the model", () => {
		// A world-aligned box around a model at 45 degrees is up to ~36 units
		// wider than the model (the Halloween coffin), so players stop short.
		expect(physics).toContain("return 90.0 * float(GetRandomInt(0, 3));");
		for (const f of [
			"supplydrop.sp",
			"supplychest.sp",
			"vault.sp",
			"faucet.sp",
			"containers.sp",
		]) {
			const src = read(`titan-supply/${f}`);
			expect(src).toContain("ang[1] = Supply_RandomYaw();");
			expect(src).not.toContain("GetRandomFloat(0.0, 360.0)");
		}
	});

	test("every box of the shape becomes a shot box that passes shots on to the visible prop", () => {
		// Bullet traces test hitboxes, which modelscale throws off: the Christmas
		// tree (scale 0.5) took no bullet, and scaled-up props caught shots in
		// the air beside them. A model-less box is hit on its box, so it is the
		// only solid part and the scaled model stays out of every trace.
		const titan = read("titan-supply.sp");
		const util = read("titan-supply/util.sp");
		expect(physics).toContain(
			"if (Supply_CreateShotBoxes(carrier, visible, row, ang[1], pos))"
		);
		expect(physics).toContain("for (int i = 0; i < row.count; i++)");
		expect(physics).toContain(
			"if (Supply_CreateShotBox(carrier, visible, mins, maxs, pos))"
		);
		expect(physics).toContain('SetVariantString("self.AddSolidFlags(4)");');
		expect(physics).toContain('AcceptEntityInput(visible, "RunScriptCode");');
		expect(physics).toContain('CreateEntityByName("info_target")');
		// Sized through the engine: bare m_vecMins/Maxs writes leave the box
		// filed at its empty spawn size, and players walked into the tree.
		expect(physics).toContain("if (!Supply_SizeShotBox(box, mins, maxs))");
		expect(physics).toContain(
			'"self.SetSolid(%d);self.SetSize(Vector(%.3f,%.3f,%.3f),Vector(%.3f,%.3f,%.3f))"'
		);
		expect(physics).toContain('AcceptEntityInput(box, "RunScriptCode");');
		// Group NONE: players, bullets, melee, projectiles and blast lines all
		// meet the box (DEBRIS skips MASK_SOLID bullets, DEBRIS_TRIGGER players).
		expect(physics).toContain("#define SUPPLY_COLLISION_SHOTS 0");
		expect(physics).toContain(
			"SetEntityCollisionGroup(box, SUPPLY_COLLISION_SHOTS);"
		);
		// The model takes no blast of its own any more, so the box passes it on.
		expect(physics).not.toContain("DMG_BLAST");
		expect(physics).toMatch(SHOT_DAMAGE_PASSED_ON);
		expect(util).toContain("Supply_ShotTarget(TR_GetEntityIndex(trace))");
		expect(titan).toContain("Supply_ShotBoxDestroyed(entity);");
	});

	test("a player's own game stops at the shot boxes too", () => {
		// The game sends an entity without a model to nobody, and a player's game
		// walks through one without a model: the server then pulls the player
		// back at every step.
		expect(physics).toContain('DispatchKeyValue(box, "spawnflags", "1");');
		expect(physics).toContain(
			'SetEntProp(box, Prop_Send, "m_nModelIndexOverrides", PrecacheModel(MDL_SUPPLY_EMPTY), 4, 0);'
		);
		expect(physics).toContain("SetEntityRenderMode(box, RENDER_NONE);");
		expect(read("titan-supply/supplydrop.sp")).toContain(
			"PrecacheModel(MDL_SUPPLY_EMPTY);"
		);
	});

	test("one blast hurts a prop once, however many of its boxes it reaches", () => {
		expect(physics).toContain(
			"float left = Supply_BlastLeft(box, visible, attacker, inflictor, damage, damagetype);"
		);
		expect(physics).toContain("float left = damage - blasts[i].damage;");
	});

	test("pickups are taken where they are seen", () => {
		const floor = read("titan-supply/floor.sp");
		expect(define("SUPPLY_PICKUP_REACH", physics)).toBeLessThanOrEqual(8);
		expect(floor.split("Supply_PickupReach(entity);").length - 1).toBe(2);
		expect(floor).toContain("Supply_GemBox(entity, g_GemHoliday[holiday]);");
	});
});
