import { AFK_SPRITES } from "@hype/contracts/afk-sprites";
import { BACKBLING_NAMES } from "@hype/contracts/backblings";
import { DEATH_RAGDOLL_LOOKS } from "@hype/contracts/death-ragdolls";
import { MINI_HAT_NAMES } from "@hype/contracts/mini-hat-names";
import {
	PET_FOOD_KEYS,
	PET_FOODS,
	petFoodFunction,
} from "@hype/contracts/pets/care";
import {
	PET_EGG_KEYS,
	petEggFunction,
	petEggName,
} from "@hype/contracts/pets/eggs";

const optionsOf = (names: Readonly<Record<string, string>>) =>
	Object.entries(names).map(([value, label]) => ({ label, value }));

/** The function lists of the kinds whose choices are fixed in the code. */
export const LOOK_LISTS = {
	afkSprite: {
		help: "Only pictures the game servers have. A new one needs its files on the servers first.",
		label: "Picture over the head",
		options: optionsOf(AFK_SPRITES),
	},
	backbling: {
		help: "Only models the game plugin has a place on the back for.",
		label: "What is on the back",
		options: optionsOf(BACKBLING_NAMES),
	},
	miniHat: {
		help: "Only hats the game plugins know the size of.",
		label: "Hat",
		options: optionsOf(MINI_HAT_NAMES),
	},
	petEgg: {
		help: "Which species and rarities an egg gives is set in the code. Without one it is the egg of the shop.",
		label: "Egg",
		options: PET_EGG_KEYS.map((key) => ({
			label: petEggName(key),
			value: petEggFunction(key),
		})),
	},
	petFood: {
		help: "Only foods the site knows. How much each one fills is set in the code.",
		label: "Food",
		options: PET_FOOD_KEYS.map((key) => ({
			label: PET_FOODS[key].name,
			value: petFoodFunction(key),
		})),
	},
	ragdoll: {
		help: "Only looks the game plugin knows. Random shows another one for every body.",
		label: "Look of the body",
		options: optionsOf(DEATH_RAGDOLL_LOOKS),
	},
} as const;
