// Every asset file the web app names in its own code (not through an index):
// the stage's class files and indexes under /assets/tf, the Climb's props and
// maps, Titan Farm's, Farm defence's and Smissmas Sleigh Run's models, the lobby's stock class models, the pets, the test
// conversion's looks, and the Titan+ skin models, the robot heads, the Backblings, and the lost
// trail and respawn effects and the killstreakers under /assets/tf2. asset-names.test.ts holds them
// against the asset tool's served manifest
// (tools/tf-assets/served-manifest.json), so a renamed or missing file fails a
// test before it fails a page; scripts/check-assets.ts requests them, and
// everything the indexes name, from a live origin.
import { BACKBLINGS, backblingModelFile } from "@hype/contracts/backblings";
import { ZONES } from "@hype/contracts/climb-engine";
import { robotHeadModelFiles } from "@hype/contracts/robot-heads";
import { KILLSTREAKERS } from "@hype/contracts/tf2-creations/loadout-item";
import {
	classFiles,
	DEFAULT_ASSET_BASE,
	indexFiles,
	itemModelUrl,
	killstreakerParticles,
	TF_CLASSES,
} from "@hype/tf-stage";

import { CLIMB_MODELS } from "@/components/arcade/climb/models";
import { defenceModels } from "@/components/arcade/farm/defence/defence-3d-spec";
import { farmModels } from "@/components/arcade/farm/farm-3d-spec";
import { sleighModels } from "@/components/arcade/sleigh/sleigh-3d-spec";
import { LOST_FX_BASE } from "@/components/commerce/plus-lost";
import { LOST_EFFECTS } from "@/components/commerce/plus-lost-effects";
import { RESPAWN_EFFECTS } from "@/components/commerce/plus-respawn-effects";
import { plusSkinFiles } from "@/components/commerce/plus-skins";
import { PETS_WITH_A_MODEL, petModelOf } from "@/components/pets/pet-model";
import { lobbyModels } from "@/components/servers/lobby/lobby-look";
import type { WornModels } from "@/components/worn-look/look";
import {
	SAMPLE_EFFECTS,
	sampleLook,
	samplePose,
} from "@/components/worn-look/sample-looks";

const TEAMS = ["red", "blu"] as const;

/** The models of Titan Farm and the Sleigh Run in the folders the served
 * manifest lists; the weapon models (the rocket, the Sandvich, the cornbread)
 * and the players' cosmetics sit in models/weapons/ and models/player/, which
 * only the item index names. */
const GAME_MANIFEST_MODELS = [
	...farmModels(),
	...defenceModels(),
	...sleighModels(),
].filter(
	(model) => !(model.startsWith("weapons/") || model.startsWith("player/"))
);

/** The model files, and the effect files, of a worn look. */
function lookFiles(look: WornModels): string[] {
	const files = [look.player, ...look.items.map((item) => item.url)];
	if (look.effect) {
		files.push(`${look.effect.base}fx/${look.effect.id}.json`);
	}
	return files;
}

export interface NamedAssets {
	/** Asset URL paths ("/assets/tf/classes/soldier.glb"). */
	files: string[];
	/** Map ids the maps index must list. */
	maps: string[];
}

export function namedAssets(): NamedAssets {
	const base = DEFAULT_ASSET_BASE;
	const looks: WornModels[] = TF_CLASSES.flatMap((tfClass) =>
		TEAMS.flatMap((team) => {
			const lobby = lobbyModels({ class: tfClass, items: [], team });
			return [
				...(lobby ? [lobby] : []),
				sampleLook(tfClass, team),
				...SAMPLE_EFFECTS.map((effect) =>
					sampleLook(tfClass, team, true, effect.id)
				),
			];
		})
	);
	looks.push(...TEAMS.map((team) => samplePose(team, "idle")));
	const files = new Set<string>([
		...TF_CLASSES.flatMap((cls) => classFiles(base, cls)),
		...indexFiles(base),
		...CLIMB_MODELS.map((model) => itemModelUrl(base, model)),
		...GAME_MANIFEST_MODELS.map((model) => itemModelUrl(base, model)),
		...looks.flatMap(lookFiles),
		...Array.from(
			{ length: PETS_WITH_A_MODEL },
			(_, i) => `${base}/${petModelOf({ species: i + 1 })}`
		),
		...plusSkinFiles(),
		...robotHeadModelFiles(),
		...BACKBLINGS.map(backblingModelFile),
		...[...LOST_EFFECTS, ...RESPAWN_EFFECTS].map(
			([id]) => `${LOST_FX_BASE}fx/${id}.json`
		),
		...KILLSTREAKERS.map(
			({ id }) => `${LOST_FX_BASE}fx/${killstreakerParticles(id)}.json`
		),
	]);
	return {
		files: [...files].sort(),
		maps: [...new Set(ZONES.map((zone) => zone.map))].sort(),
	};
}
