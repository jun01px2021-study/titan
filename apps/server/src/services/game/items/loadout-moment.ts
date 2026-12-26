// `items.loadout.moment` (#2024): the game tells that the player plays another
// class, or that a new life, round or map starts. The preset tied to the class
// or a random one is taken then, and a preset that shuffles by itself rolls
// again. Which one it is, are the rules in services/inventory/presets/moments.ts.
import { presetNameOf } from "@hype/contracts/loadout-presets";
import { LoadoutPresetsModel, ProfileModel } from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";
import { itemsLoadoutMoment } from "@hype/game-contract";

import { saveActivePreset } from "../../inventory/loadout";
import { linkedPreset } from "../../inventory/loadout-servers";
import { readPresets } from "../../inventory/presets/list";
import { isDue, presetForMoment } from "../../inventory/presets/moments";
import { registerEvent } from "../core/registry";
import { autoShuffleOf, entryOf } from "./auto-shuffle";
import { activePreset, ownerOf } from "./common";
import { presetStamp, titleChanged } from "./loadout";
import { rollPreset, rollRandomSlots } from "./rolls";

export function registerLoadoutMomentEvent(): void {
	registerEvent(itemsLoadoutMoment, async (ctx, p, session) => {
		const owner = ownerOf(ctx);
		const { userId } = owner;
		const list = await readPresets(userId, session);
		const profile = await ProfileModel.findOne(
			{ userId },
			{ gameSettings: 1, gameSettingsUpdatedAt: 1, serverPresets: 1 },
			{ session }
		).lean();
		const current = activePreset(profile, ctx.server);
		const stamp = presetStamp(profile);
		// A preset tied to this server (#169) stays, and so does one the player
		// chose after this moment.
		const stays =
			linkedPreset(profile, ctx.server) !== null ||
			(stamp !== null && stamp > ctx.occurredAt);
		const next = stays
			? { before: list.before, preset: current }
			: presetForMoment(
					list,
					current,
					{ classType: p.class, when: p.when },
					(count) => randomInt(0, count)
				);
		const { preset } = next;
		const changed = preset !== current;
		if (next.before !== list.before) {
			await LoadoutPresetsModel.updateOne(
				{ userId },
				{ $set: { before: next.before } },
				{ session }
			);
		}
		if (changed) {
			await saveActivePreset(owner, preset, session);
			await ProfileModel.updateOne(
				{ userId },
				{ $set: { "gameSettingsUpdatedAt.loadoutPreset": ctx.occurredAt } },
				{ session }
			);
			await rollPreset(ctx, owner, preset, { missingOnly: true });
			ctx.touch(owner.steamId, "settings");
			titleChanged(ctx, owner);
		}
		const entry = entryOf(list, preset);
		const auto = autoShuffleOf(entry);
		const shuffles = auto !== null && isDue(auto.when, p.when);
		if (shuffles) {
			await rollRandomSlots(ctx, owner, preset, { only: [...auto.keys] });
		}
		if (changed || shuffles || next.before !== list.before) {
			ctx.touch(owner.steamId, "loadout");
		}
		return {
			changed,
			name: presetNameOf(entry ?? { id: preset }),
			preset,
		};
	});
}
