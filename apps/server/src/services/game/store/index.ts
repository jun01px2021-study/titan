// Game domain: store — owned by the store domain (docs/game/ARCHITECTURE.md §15.2).
//
// Registers (called once by ../index.ts):
// - events `store.purchase`, `store.cart.add`, `store.cart.set`,
//   `store.cart.clear`, `store.cart.checkout`, `store.use`, `store.consume`,
//   `store.consume.undelivered`, `store.showdown.win`, `store.buddy` (all
//   class value);
// - the `chest` reward kind of the kernel (one chest item of a rarity);
// - a plausibility hook binding `store.consume.undelivered`,
//   `store.showdown.win` and `store.buddy` to the install of the consume;
// - the server section `catalog` (rev + count; `GET /catalog` serves pages);
// - cheat codes: the player section `cheats` (active personal codes) and the
//   server section `cheats` (the shared code and its cooldown), with a rev
//   watch for the Double XP code used on the website;
// - the player section `spells` (#1681): the Halloween spells that are on.
//
// Apart from `cheats` and `spells` the store owns no player snapshot section: the plugins
// read `inventory.consumables`, `loadout.slots.*` (items) and
// `wallet.credits` (economy) through titan-api.
import {
	CatalogSectionSchema,
	CheatsSectionSchema,
	CheatsServerSectionSchema,
	SpellsSectionSchema,
	storeBuddy,
	storeCartAdd,
	storeCartCheckout,
	storeCartClear,
	storeCartSet,
	storeConsume,
	storeConsumeUndelivered,
	storePurchase,
	storeShowdownWin,
	storeUse,
} from "@hype/game-contract";

import {
	registerEvent,
	registerPlausibilityHook,
	registerRevWatch,
	registerServerSection,
	registerSnapshotSection,
} from "../core/registry";
import { registerRewardHandler } from "../core/rewards";
import { applyBuddy } from "./buddy";
import { applyCartCheckout, applyCartClear, applyCartSet } from "./cart";
import { catalogSection } from "./catalog";
import { cheatsSection, cheatsServerSection } from "./cheats";
import {
	applyConsume,
	applyUndelivered,
	undeliveredPlausibility,
} from "./consume";
import { chestRewardHandler } from "./grants";
import { applyCartAdd, applyPurchase } from "./purchase";
import { applyShowdownWin } from "./showdown";
import { spellsSection } from "./spells";
import { applyUse } from "./use";

let registered = false;

/** Register the store domain's handlers. */
export function register(): void {
	if (registered) {
		return;
	}
	registered = true;

	registerEvent(storePurchase, (ctx, payload) => applyPurchase(ctx, payload));
	registerEvent(storeCartAdd, (ctx, payload) => applyCartAdd(ctx, payload));
	registerEvent(storeCartSet, (ctx, payload) => applyCartSet(ctx, payload));
	registerEvent(storeCartClear, (ctx) => applyCartClear(ctx));
	registerEvent(storeCartCheckout, (ctx, payload) =>
		applyCartCheckout(ctx, payload)
	);
	registerEvent(storeUse, (ctx, payload) => applyUse(ctx, payload));
	registerEvent(storeConsume, (ctx, payload) => applyConsume(ctx, payload));
	registerEvent(storeConsumeUndelivered, (ctx, payload) =>
		applyUndelivered(ctx, payload)
	);
	registerPlausibilityHook(
		storeConsumeUndelivered.type,
		undeliveredPlausibility
	);
	registerEvent(storeShowdownWin, (ctx, payload) =>
		applyShowdownWin(ctx, payload)
	);
	registerPlausibilityHook(storeShowdownWin.type, undeliveredPlausibility);
	registerEvent(storeBuddy, (ctx, payload) => applyBuddy(ctx, payload));
	registerPlausibilityHook(storeBuddy.type, undeliveredPlausibility);

	registerRewardHandler("chest", chestRewardHandler);

	registerServerSection("catalog", {
		load: () => catalogSection(),
		schema: CatalogSectionSchema,
	});
	registerServerSection("cheats", {
		load: ({ server }) => cheatsServerSection({ server }),
		schema: CheatsServerSectionSchema,
	});
	registerSnapshotSection("cheats", {
		load: ({ userId }) => cheatsSection({ userId }),
		schema: CheatsSectionSchema,
	});
	// A Double XP code used on the website reaches the player's game (#264).
	registerRevWatch({
		collection: "game_cheat_codes",
		keyOf: (doc) =>
			typeof doc.steamId === "string" ? { steamId: doc.steamId } : null,
		sections: ["cheats"],
	});
	registerSnapshotSection("spells", {
		load: ({ steamId, userId }) => spellsSection({ steamId, userId }),
		schema: SpellsSectionSchema,
	});
}
