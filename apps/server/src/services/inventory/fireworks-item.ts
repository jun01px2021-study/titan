// The Fireworks Show (#1979): a minute of fireworks over the whole map for
// everyone. titan-seasonal plays it (fireworks_item.sp) and titan-consumables
// starts it after the consume (fireworks.sp), so one that could not start is
// refunded. The numbers in the text are those of the plugins' shared include,
// titan/common/fireworks.inc.
import type { ReleasedItemDef } from "./released-items";

export const FIREWORKS_SHOW_ID = 4998;

export const FIREWORKS_SHOW: ReleasedItemDef = {
	description:
		"Starts a fireworks show over the whole map for everyone on the server: 1 minute, with an opening and a big finale. The whole server is told who launched it. It is only a show: nobody is hurt, moved or set on fire. Works in every game mode on maps with open sky, during MvM waves too. One show at a time, then a 30 minute wait on that server before anyone can launch the next one. Refused and not spent while another fireworks show is on, just before and during a New Year show, while that wait runs, on maps without open sky and when the server is too full of objects. Players with Low Performance Mode on do not see it.",
	function: "Item_FireworksShow",
	image: "art/items/fireworks-show.webp",
	legacyId: FIREWORKS_SHOW_ID,
	name: "Fireworks Show",
	price: 9_999_900,
	quality: "Corrupted",
	type: "Consumable",
};
