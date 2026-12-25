// What the Quick access card shows (#2049), worked out from what the pets and
// the "!" marks requests answer. No rule of its own about pets or rewards.
import type {
	OwnPet,
	PetEggStock,
	PetFoodStock,
	PetsResponse,
} from "@hype/contracts/pets/api";
import { bestPetFood } from "@hype/contracts/pets/care";
import type { News, NewsTodoKind } from "@hype/contracts/whats-new";

/** What waits, the most urgent first: what is lost soonest is on top. */
export const TODO_ORDER = [
	"item-offer",
	"trade-offer",
	"post-ending",
	"advent-door",
	"daily-reward",
	"fortune-check-in",
	"farm-check-in",
	"sleigh-route",
	"farm-harvest",
	"farm-water",
	"contract-reward",
	"weekly-reward",
	"santa-gift",
	"guild-invite",
	"guild-request",
	"mission-changes",
	"titan-plus",
] as const satisfies readonly NewsTodoKind[];

/** Rows before "Show all". */
export const TODO_ROWS = 5;

/** One row: a kind of thing that waits, and which ones. */
export interface QuickTodo {
	ids: string[];
	kind: NewsTodoKind;
}

export function quickTodos(news: News | undefined): QuickTodo[] {
	const waiting = news?.sections.flatMap(({ todo }) => todo ?? []) ?? [];
	return TODO_ORDER.flatMap((kind) => {
		const ids = new Set(
			waiting.filter((one) => one.kind === kind).map(({ id }) => id)
		);
		return ids.size > 0 ? [{ ids: [...ids], kind }] : [];
	});
}

export type QuickPetState =
	| { kind: "choose" }
	| { egg: PetEggStock; kind: "hatch" }
	| { kind: "none" }
	| { kind: "worn"; pet: OwnPet };

/** `canHatch` is false for a player who may not see games of chance. */
export function quickPetState(
	{ eggs, total, worn }: Pick<PetsResponse, "eggs" | "total" | "worn">,
	canHatch: boolean
): QuickPetState {
	if (worn) {
		return { kind: "worn", pet: worn };
	}
	if (total > 0) {
		return { kind: "choose" };
	}
	const egg = canHatch ? eggs.find(({ count }) => count > 0) : undefined;
	return egg ? { egg, kind: "hatch" } : { kind: "none" };
}

/** The foods a player has, and the one for a single tap; null for a full pet. */
export function petMeals(
	pet: Pick<OwnPet, "favouriteFood" | "food">,
	foods: readonly PetFoodStock[]
): { best: PetFoodStock | null; held: PetFoodStock[] } {
	const held = foods.filter(({ count }) => count > 0);
	return { best: bestPetFood(pet.food, pet.favouriteFood, held), held };
}
