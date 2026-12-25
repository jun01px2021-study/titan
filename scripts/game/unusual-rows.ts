/**
 * What gen-unusuals.ts writes for Unusual titles, building titles and
 * gravestones (#1449, #1725):
 *
 * - `@hype/contracts` `unusual-hat-rows.ts` and `unusual-taunt-weapon-rows.ts`:
 *   every effect with its name, and which ones a chest does not give.
 * - `titan-hud/unusual_data.sp`: how far each effect moves up or down, so it
 *   plays around the letters. TF2 made these effects for a hat, a taunt or a
 *   weapon: some lie flat at their point, others stand 120 units high on it.
 * - `titan-tf2loadout/effects_data.sp`: the particle system of each taunt effect
 *   by its number, so no server has to search the game's memory for it (#2041).
 *
 * The first two come from the shape of each effect in unusual-shapes-*.txt, which
 * measure-unusuals.ts reads from the game's particle files.
 */
import type { EffectKind, UnusualEffect } from "./gen-unusuals";

export const UNUSUAL_DATA_PATH =
	"game/tf/addons/sourcemod/scripting/titan-hud/unusual_data.sp";
export const TAUNT_EFFECTS_PATH =
	"game/tf/addons/sourcemod/scripting/titan-tf2loadout/effects_data.sp";
/** Hat effects, then taunt and weapon effects. */
export const UNUSUAL_SHAPES_PATHS = [
	"scripts/game/unusual-shapes-hat.txt",
	"scripts/game/unusual-shapes-taunt.txt",
] as const;

/** What is seen of an effect around its own point, in game units. */
export interface UnusualShape {
	/** Share of what is seen that lies on the ground under a player, in percent. */
	ground: number;
	high: number;
	low: number;
	width: number;
}

/** A long title is about 100 units wide; an effect wider than this covers the player and the view. */
const WIDTH_MAX = 150;
/** An effect taller than this has no middle: part of it never stops rising or falling. */
const TALL_MAX = 250;
/** More than this on the ground, and the effect plays at the feet, not at the title. */
const GROUND_ROLL_MAX = 50;
/** An effect that reaches the ground falls from its point, so the point stays at the letters. */
const GROUND_MOVE_MAX = 10;

/** The effects of Unusual titles, split by what TF2 puts them on. */
const EFFECT_ROW_FILES: {
	constant: string;
	kinds: EffectKind[];
	path: string;
	what: string;
}[] = [
	{
		constant: "UNUSUAL_HAT_ROWS",
		kinds: ["hat"],
		path: "packages/contracts/src/unusual-hat-rows.ts",
		what: "a hat",
	},
	{
		constant: "UNUSUAL_TAUNT_WEAPON_ROWS",
		kinds: ["taunt", "weapon"],
		path: "packages/contracts/src/unusual-taunt-weapon-rows.ts",
		what: "a taunt or a weapon",
	},
];

/** The lines "system|low|high|width|ground" of the shape files; "#" starts a comment. */
export function parseShapes(text: string): Map<string, UnusualShape> {
	const shapes = new Map<string, UnusualShape>();
	for (const line of text.split("\n")) {
		if (line.trim() === "" || line.startsWith("#")) {
			continue;
		}
		const [system, ...rest] = line.trim().split("|");
		const [low, high, width, ground] = rest.map(Number);
		if (
			!system ||
			rest.length !== 4 ||
			rest.some((n) => !Number(n) && n !== "0")
		) {
			throw new Error(`unusual-shapes: not a shape: ${line}`);
		}
		shapes.set(system, { ground, high, low, width } as UnusualShape);
	}
	return shapes;
}

/** How far the effect's point goes from the middle of the letters, up above 0: its own middle is then there. */
export function shapeOffset({ ground, high, low }: UnusualShape): number {
	if (ground > GROUND_MOVE_MAX || high - low > TALL_MAX) {
		return 0;
	}
	return -Math.round((low + high) / 2) || 0;
}

/** Whether a chest gives the effect; a copy that has one it does not give keeps it. */
export const shapeRolls = ({ ground, high, low, width }: UnusualShape) =>
	width <= WIDTH_MAX && ground <= GROUND_ROLL_MAX && high - low <= TALL_MAX;

/**
 * The particle system the game plays (contracts/unusual-effect-list.ts
 * unusualGameSpec): a weapon effect has one per weapon model.
 */
const playedSystem = ({ kind, system }: UnusualEffect) =>
	kind === "weapon" ? `${system}_scattergun` : system;

/** One effect per name to a player: the red one stands for both teams, as TF2's own items store it. */
function oneTeam(effects: UnusualEffect[]): UnusualEffect[] {
	const systems = new Set(effects.map((effect) => effect.system));
	return effects.filter(
		(effect) =>
			effect.team !== "blue" ||
			!systems.has(effect.system.replace("teamcolor_blue", "teamcolor_red"))
	);
}

/** The effects without a shape: measure-unusuals.ts has to run again. */
export const withoutShape = (
	effects: UnusualEffect[],
	shapes: Map<string, UnusualShape>
): string[] =>
	oneTeam(effects)
		.map(playedSystem)
		.filter((system) => !shapes.has(system));

/** The files with the effects of Unusual titles: one row per effect. */
export function renderEffectRows(
	effects: UnusualEffect[],
	shapes: Map<string, UnusualShape>
): [string, string][] {
	const row = (effect: UnusualEffect): string => {
		const shape = shapes.get(playedSystem(effect));
		const { id, kind, name, system } = effect;
		const mark = shape && !shapeRolls(shape) ? ["out"] : [];
		return JSON.stringify([id, kind, system, name, ...mark].join("|"));
	};
	return EFFECT_ROW_FILES.map(({ constant, kinds, path, what }) => [
		path,
		`// Every TF2 unusual effect of ${what} (#1449).
//
// GENERATED by \`bun run game:unusuals <Team Fortress 2/tf folder>\`
// (scripts/game/gen-unusuals.ts) from the game's item schema. Do not edit by
// hand: run it again after a TF2 update that adds unusual effects.

/** "id|kind|particle system|name", newest first in each kind; a team-coloured effect once, by its red id. "|out" at the end: no chest gives it (#1725). */
export const ${constant} = [
${oneTeam(effects)
	.filter(({ kind }) => kinds.includes(kind))
	.map((effect) => `\t${row(effect)},`)
	.join("\n")}
] as const;
`,
	]);
}

/** The table of the taunt in a TF2 loadout: effect number, particle system (#2041). */
export function renderTauntEffects(
	effects: readonly Pick<UnusualEffect, "id" | "kind" | "system">[]
): string {
	const systems = new Set(effects.map(({ system }) => system));
	const rows = effects.filter(
		({ kind, system }) =>
			kind === "taunt" &&
			!(
				system.includes("teamcolor_blue") &&
				systems.has(system.replace("teamcolor_blue", "teamcolor_red"))
			)
	);
	return `// titan-tf2loadout: the particle system of each Unusual taunt effect (#2041).
// GENERATED by \`bun run game:unusuals <Team Fortress 2/tf folder>\`
// (scripts/game/gen-unusuals.ts) from the game's item schema. Do not edit by
// hand: run it again after a TF2 update that adds unusual effects. A search in
// the game's own list (tf_econ_data) once never ended and stopped the server.

// The effect numbers (${rows.length}), newest first; a team colour once, by its red number.
int g_iTauntEffects[] =
{
${rows.map(({ id }) => `\t${id}`).join(",\n")}
};

// Their particle systems, in the same order.
char g_sTauntEffects[][] =
{
${rows.map(({ system }) => `\t"${system}"`).join(",\n")}
};
`;
}

/** The plugin's table: each effect and how far its point goes from the middle of the letters. */
export function renderUnusualData(
	effects: UnusualEffect[],
	shapes: Map<string, UnusualShape>
): string {
	const rows = oneTeam(effects).flatMap((effect): [string, number][] => {
		const system = playedSystem(effect);
		const shape = shapes.get(system);
		return shape ? [[system, shapeOffset(shape)]] : [];
	});
	return `// titan-hud: where each effect of an Unusual title goes (#1725).
// GENERATED by \`bun run game:unusuals <Team Fortress 2/tf folder>\`
// (scripts/game/gen-unusuals.ts) from scripts/game/unusual-shapes-*.txt. Do not
// edit by hand.

// Every effect the server can send (${rows.length}), by its particle system.
char g_sUnusualSystems[][] =
{
${rows.map(([system]) => `\t"${system}"`).join(",\n")}
};

// How far the effect's point goes from the middle of the letters, in the same
// order: below 0 for one that stands on its point, 0 for a flat one.
float g_flUnusualOffsets[] =
{
${rows.map(([system, offset], i) => `\t${offset.toFixed(1)}${i < rows.length - 1 ? "," : ""} // ${system}`).join("\n")}
};
`;
}
