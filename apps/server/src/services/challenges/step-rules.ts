// The rules a campaign step is played under (titan#1329): the classes, maps,
// game modes and time limit of its Titan Law filter, for the chips under its
// task on the Campaign tab. Everything else stays in the step's own words.
import type { HubStepRules } from "@hype/contracts/challenges";
import { namedModes } from "@hype/contracts/law-fit";
import { isUnreadableFilter } from "@hype/game-contract";

import { PAUSED_GAMEMODE } from "../game/challenges-contracts/game-fit";
import { filterOf, type LawSource } from "../game/challenges-contracts/law";

type MapRules = NonNullable<
	NonNullable<ReturnType<typeof filterOf>["maps"]>["any"]
>;

const mapRules = (rules: MapRules | undefined): HubStepRules["maps"] =>
	(rules ?? []).map((m) =>
		m.wave === undefined
			? { match: m.match, pattern: m.pattern }
			: { match: m.match, pattern: m.pattern, wave: m.wave }
	);

/** The step's rules, or undefined when it has none to show. */
export function stepRules(source: LawSource): HubStepRules | undefined {
	const filter = filterOf(source);
	// A rule that can't be read counts nothing: no chips that would say where.
	if (isUnreadableFilter(filter)) {
		return undefined;
	}
	const fromStart = (filter.startTimer?.seconds ?? 0) > 0;
	const seconds =
		(fromStart ? filter.startTimer?.seconds : filter.timer?.seconds) ??
		filter.maxDuration ??
		0;
	const rules: HubStepRules = {
		classes: [...(filter.self?.classes ?? [])],
		maps: mapRules(filter.maps?.any),
		// The hold is no mode: a campaign that ended shows its steps (#2000).
		modes: namedModes(filter.gamemodes?.any).filter(
			(mode) => mode !== PAUSED_GAMEMODE
		),
		timeLimit: seconds > 0 ? { fromStart, seconds } : null,
	};
	const not = {
		maps: mapRules(filter.maps?.none),
		modes: [...(filter.gamemodes?.none ?? [])],
	};
	if (not.maps.length + not.modes.length > 0) {
		rules.not = not;
	}
	const shown =
		rules.classes.length + rules.maps.length + rules.modes.length > 0 ||
		rules.timeLimit !== null;
	return shown ? rules : undefined;
}
