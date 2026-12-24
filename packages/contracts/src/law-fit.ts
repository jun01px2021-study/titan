// Where a Titan Law rule can count: its map and game mode rules against a
// place (a map, one of its missions, the modes a server runs there). Pure and
// without zod, so the website's buttons read it too (titantf/titan#1894).

/** One map rule of a `LawFilter`. */
export interface MapRuleLike {
	caseSensitive?: boolean | undefined;
	match: "contains" | "exact";
	pattern: string;
	wave?: unknown;
}

/** The parts of a `LawFilter` that name a place. */
export interface PlaceFilter {
	gamemodes?:
		| {
				any?: readonly string[] | undefined;
				none?: readonly string[] | undefined;
		  }
		| undefined;
	maps?:
		| {
				any?: readonly MapRuleLike[] | undefined;
				none?: readonly MapRuleLike[] | undefined;
		  }
		| undefined;
}

/**
 * One gamemode rule against a mode name, as the plugin reads it
 * (Law_GamemodeRuleMatches): `#` is dropped, a `*` anywhere means "contains",
 * case does not matter.
 */
export function gamemodeRuleMatches(rule: string, name: string): boolean {
	const contains = rule.includes("*");
	const match = rule.replaceAll("#", "").replaceAll("*", "").trim();
	if (match === "") {
		return contains;
	}
	const have = name.toLowerCase();
	const want = match.toLowerCase();
	return contains ? have.includes(want) : have === want;
}

/**
 * One map rule against the map being played, as the plugin reads it
 * (Objective_IsLocal): "contains" or the whole name, any case unless the
 * rule says so; an exact rule may also name a mission of the map
 * (`mvm_decoy_advanced` on mvm_decoy) when `missions` is set.
 */
export function mapRuleMatches(
	rule: MapRuleLike,
	map: string,
	missions: boolean
): boolean {
	const have = rule.caseSensitive ? map : map.toLowerCase();
	const want = rule.caseSensitive ? rule.pattern : rule.pattern.toLowerCase();
	if (rule.match === "contains") {
		return have.includes(want);
	}
	return have === want || (missions && want.startsWith(`${have}_`));
}

/** What a player wants to play: one mission, or any place a rule counts. */
export type PlaceTarget =
	| { kind: "mission"; map: string; mission: string }
	| {
			gamemodes: { any: string[]; none: string[] };
			kind: "rule";
			maps: { any: MapRuleLike[]; none: MapRuleLike[] };
	  };

/** Limits of a rule sent to the server. */
export const PLACE_RULES_MAX = 200;
export const PLACE_NAME_MAX = 100;

const ownRule = ({ caseSensitive, match, pattern }: MapRuleLike) => ({
	...(caseSensitive ? { caseSensitive } : {}),
	match,
	pattern,
});

const names = (rules: readonly string[] | undefined) =>
	(rules ?? []).filter((rule) => rule !== "");

/** A mode rule that takes every mode asks for none. */
const asksForMode = (rule: string) =>
	rule.replaceAll("#", "").replaceAll("*", "").trim() !== "";

/**
 * The modes a rule counts in, to show or list: none when one of them takes
 * every mode ("*"), as that is no limit (#1986).
 */
export function namedModes(rules: readonly string[] | undefined): string[] {
	const modes = names(rules);
	return modes.every(asksForMode) ? modes : [];
}

/**
 * The places a rule counts, or null when it asks for no certain map, mission
 * or mode. A "not on" rule for one wave leaves the map in, as the plugin does.
 */
export function ruleTarget(
	filter: PlaceFilter | null | undefined
): PlaceTarget | null {
	const any = (filter?.maps?.any ?? []).map(ownRule);
	const none = (filter?.maps?.none ?? [])
		.filter((rule) => rule.wave === undefined || rule.wave === null)
		.map(ownRule);
	const modes = names(filter?.gamemodes?.any);
	const notModes = names(filter?.gamemodes?.none);
	const certain =
		any.some((rule) => rule.pattern !== "") ||
		(modes.length > 0 && modes.every(asksForMode));
	const patterns = [
		...any.map((rule) => rule.pattern),
		...none.map((rule) => rule.pattern),
		...modes,
		...notModes,
	];
	if (
		!certain ||
		patterns.length > PLACE_RULES_MAX ||
		patterns.some((text) => text.length > PLACE_NAME_MAX)
	) {
		return null;
	}
	return {
		gamemodes: { any: modes, none: notModes },
		kind: "rule",
		maps: { any, none },
	};
}

/** A map with the modes that run there; `mission` null: no certain one. */
export interface Place {
	map: string;
	mission: string | null;
	modes: readonly string[];
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * A map rule against a place. An exact rule that names a mission of the map
 * needs that mission, not only its map.
 */
function mapRuleFits(rule: MapRuleLike, { map, mission }: Place): boolean {
	return (
		mapRuleMatches(rule, map, false) ||
		(rule.match === "exact" && mission !== null && same(rule.pattern, mission))
	);
}

/** Does what the player wants count at this place? */
export function placeFits(target: PlaceTarget, place: Place): boolean {
	if (target.kind === "mission") {
		return (
			same(target.map, place.map) &&
			place.mission !== null &&
			same(target.mission, place.mission)
		);
	}
	const { gamemodes, maps } = target;
	return (
		!maps.none.some((rule) => mapRuleMatches(rule, place.map, false)) &&
		(maps.any.length === 0 ||
			maps.any.some((rule) => mapRuleFits(rule, place))) &&
		place.modes.some(
			(mode) =>
				(gamemodes.any.length === 0 ||
					gamemodes.any.some((rule) => gamemodeRuleMatches(rule, mode))) &&
				!gamemodes.none.some((rule) => gamemodeRuleMatches(rule, mode))
		)
	);
}

/**
 * The places of one map that fit: the map with whatever mission it picks, or
 * only the missions the target names. A map with an empty `missions` list has
 * none to play.
 */
export function placesOnMap(
	target: PlaceTarget,
	map: string,
	modes: readonly string[],
	missions: readonly string[] | undefined
): Place[] {
	const anyMission = { map, mission: null, modes };
	if (missions?.length !== 0 && placeFits(target, anyMission)) {
		return [anyMission];
	}
	return (missions ?? [])
		.map((mission) => ({ map, mission, modes }))
		.filter((place) => placeFits(target, place));
}

/** One text per target, to tell the button that was pressed from the others. */
export function targetKey(target: PlaceTarget): string {
	if (target.kind === "mission") {
		return `${target.map}|${target.mission}`.toLowerCase();
	}
	const rule = ({ caseSensitive, match, pattern }: MapRuleLike) =>
		`${match}${caseSensitive ? "!" : ""}:${pattern}`;
	return JSON.stringify([
		target.maps.any.map(rule),
		target.maps.none.map(rule),
		target.gamemodes.any,
		target.gamemodes.none,
	]);
}
