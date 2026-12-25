// The player skins a pet can be shown as (#366): every skin of the skin menu
// that has a row of its own in pets.cfg, which gives it the size, height and
// moves of a pet. The Civilian, the fridge, the water barrel and the statue
// skins have none, so no pet can look like them. Who may pick a look is who may
// pick the skin: everyone for a free one, Titan+ for the others.
//
// The same rows are in pets_tf2/looks.sp; scripts/game/pets-looks.test.ts keeps
// both and pets.cfg in step.
import { SKIN_MODELS_FREE, SKIN_MODELS_PLUS } from "./cosmetic-options";

/** Skin model to its number in `configs/pets.cfg`. */
const PET_LOOK_NUMBERS: Readonly<Record<string, number>> = {
	"models/bots/demo/bot_demo.mdl": 107,
	"models/bots/demo/bot_sentry_buster.mdl": 96,
	"models/bots/demo_boss/bot_demo_boss.mdl": 116,
	"models/bots/engineer/bot_engineer.mdl": 109,
	"models/bots/headless_hatman.mdl": 92,
	"models/bots/heavy/bot_heavy.mdl": 108,
	"models/bots/heavy_boss/bot_heavy_boss.mdl": 117,
	"models/bots/medic/bot_medic.mdl": 110,
	"models/bots/merasmus/merasmus.mdl": 89,
	"models/bots/pyro/bot_pyro.mdl": 106,
	"models/bots/pyro_boss/bot_pyro_boss.mdl": 115,
	"models/bots/scout/bot_scout.mdl": 104,
	"models/bots/scout_boss/bot_scout_boss.mdl": 113,
	"models/bots/skeleton_sniper/skeleton_sniper.mdl": 118,
	"models/bots/skeleton_sniper_boss/skeleton_sniper_boss.mdl": 153,
	"models/bots/sniper/bot_sniper.mdl": 111,
	"models/bots/soldier/bot_soldier.mdl": 105,
	"models/bots/soldier_boss/bot_soldier_boss.mdl": 114,
	"models/bots/spy/bot_spy.mdl": 112,
	"models/player/demo.mdl": 49,
	"models/player/engineer.mdl": 51,
	"models/player/heavy.mdl": 50,
	"models/player/items/taunts/yeti/yeti.mdl": 55,
	"models/player/medic.mdl": 52,
	"models/player/pyro.mdl": 48,
	"models/player/scout.mdl": 46,
	"models/player/sniper.mdl": 53,
	"models/player/soldier.mdl": 47,
	"models/player/spy.mdl": 54,
	"models/props_foliage/cactus01.mdl": 86,
	"models/props_gameplay/resupply_locker.mdl": 67,
};

export interface PetLook {
	/** The player skin: the value of `cosmetics.set` and what is stored. */
	model: string;
	/** The skin needs Titan+. */
	plus: boolean;
	/** Its number in `configs/pets.cfg`. */
	species: number;
}

const looksOf = (models: readonly string[], plus: boolean): PetLook[] =>
	models.flatMap((model) => {
		const species = PET_LOOK_NUMBERS[model];
		return species ? [{ model, plus, species }] : [];
	});

/** Every look in the order of the skin menu, the free ones first. */
export const PET_LOOKS: readonly PetLook[] = [
	...looksOf(SKIN_MODELS_FREE, false),
	...looksOf(SKIN_MODELS_PLUS, true),
];

const byModel = new Map(PET_LOOKS.map((look) => [look.model, look]));

/** The look of a skin model; null for "", and for a skin no pet can have. */
export const petLook = (model: string | null | undefined): PetLook | null =>
	byModel.get(model ?? "") ?? null;
