// Missions made with the Mission Maker's own code (#919), for a real TF2 server to play from the first wave to the
// last: one for each level, on Valve's maps. Each passes the tool's checks and is still the same after an import.
// .github/workflows/mission-maker-play.yml runs it, then game/tests/missions/map-try.sh plays them.
//
//   bun apps/web/scripts/mission-maker-play.ts <folder> [seed]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { newMission } from "@/lib/mvm/mission";
import { checkMission } from "@/lib/mvm/mission-checks";
import { exportPop } from "@/lib/mvm/pop-export";
import { importPop } from "@/lib/mvm/pop-import";
import { LEVELS } from "@/lib/mvm/presets/ready";
import { ROLL_PARTS, rollMission } from "@/lib/mvm/randomize/roll";
import { THEMES } from "@/lib/mvm/randomize/themes";
import { makeDice } from "@/lib/randomize/dice";

const MAPS = ["mvm_decoy", "mvm_coaltown", "mvm_mannworks", "mvm_bigrock"];
const WAVES = 3;
const EVERYTHING = new Set(ROLL_PARTS.map(({ id }) => id));

const [folder, seedText = "919"] = process.argv.slice(2);
const seed = Number(seedText);
if (!folder || Number.isNaN(seed)) {
	throw new Error("usage: mission-maker-play.ts <folder> [seed]");
}

const missions = join(folder, "ready/scripts/population");
mkdirSync(missions, { recursive: true });
const rows = LEVELS.map((level, i) => {
	const dice = makeDice(seed + i);
	const map = MAPS[i % MAPS.length] ?? "mvm_decoy";
	const start = { ...newMission(), map, name: `Made with titan.tf, ${level}` };
	const mission = rollMission(dice, start, EVERYTHING, {
		level,
		theme: dice.pick(THEMES).id,
		waves: WAVES,
	});
	const errors = checkMission(mission)
		.filter((check) => check.level === "error")
		.map(({ message }) => message);
	if (errors.length > 0) {
		throw new Error(`${map}: ${errors.join("; ")}`);
	}
	const pop = exportPop(mission);
	const again = importPop(pop, { map });
	if (!again.ok || exportPop(again.mission) !== pop) {
		throw new Error(`${map}: another file after an import`);
	}
	const name = `${map}_titan_${level}`;
	writeFileSync(join(missions, `${name}.pop`), pop);
	// A row of map-scan.py: what map-try.py reads.
	const own = { as: name, lacks: [], own: true, waves: mission.waves.length };
	return { map, missions: { [name]: own }, ready: true, rotation: [] };
});
writeFileSync(join(folder, "scan.json"), JSON.stringify(rows));
process.stdout.write(`${rows.length} missions in ${missions}\n`);
