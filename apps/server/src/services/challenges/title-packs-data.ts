// The "Special Robots" pack of ./title-packs.ts and the shape of such a pack.
// Data only: scripts/game/contract-pools.ts reads it without the website's
// settings or database.
import type { TitleDefinitionInput } from "../titles/grants";
import {
	AUSTRALIUM,
	CURSED,
	OVERCLOCKED,
	type SpecialRobot,
} from "./special-robots";

export interface TitleStep {
	description: string;
	goal: number;
	/** `Challenge.stepKey`. */
	key: string;
	/** The code the game server reports (LawModule.code). */
	module: string;
	name: string;
	title: TitleDefinitionInput;
}

export interface TitlePack {
	/** The title for finishing every step; null: no set bonus. */
	bonus: TitleDefinitionInput | null;
	category: string;
	description: string;
	/** The pack's own picture, set while staff chose none. */
	image?: string;
	/** `ChallengeSet.seasonKey`. */
	key: string;
	name: string;
	steps: TitleStep[];
}

const robotStep = (
	robot: SpecialRobot,
	goal: number,
	key: string,
	text: string
): TitleStep => ({
	description: `Destroy ${goal} ${robot.name} robots, or help to: an assist counts. In MvM and on the normal servers they visit.`,
	goal,
	key: `special-robots/${robot.module}`,
	module: robot.module,
	name: `Destroy ${goal} ${robot.name} robots`,
	title: { color: robot.color, key, text },
});

export const SPECIAL_ROBOT_PACK: TitlePack = {
	bonus: {
		color: "#E7B53B",
		key: "event.robot-collector",
		text: "Robot Collector",
	},
	category: "Special Robots",
	description:
		"Overclocked, Australium and Cursed robots carry more health and hit harder. A title for each kind, and one more for all three.",
	image: "/art/challenges/special-robots.webp",
	key: "special-robots",
	name: "Special Robots",
	steps: [
		robotStep(OVERCLOCKED, 25, "event.robot-overclocked", "Circuit Breaker"),
		robotStep(AUSTRALIUM, 10, "event.robot-australium", "Gold Digger"),
		robotStep(CURSED, 5, "event.robot-cursed", "Curse Breaker"),
	],
};
