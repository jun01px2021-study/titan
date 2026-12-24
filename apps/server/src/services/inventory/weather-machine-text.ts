// The Weather Machine also offers the themes of a map (#330), so the item that
// is on sale already says so before it is used.
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";
import { WEATHER_MACHINE } from "./released-items";

/** The texts it had before: only snow, then the four kinds of weather. */
export const OLD_WEATHER_MACHINE_TEXTS = [
	"Makes it snow on the server for the rest of the map. One per map; refused and not spent while it already snows. Players who turned snow off keep it off. Not usable in MvM, Attack on Teufort or Dodgeball.",
	"Pick the weather of the server for the rest of the map: snow, fog, a storm or an ash haze. One per map; refused and not spent when the weather cannot be changed. Players who turned snow and fog off do not see it. Not usable in MvM, Attack on Teufort or Dodgeball.",
];

/**
 * The listed Weather Machine (and its variants, which share the function) gets
 * the text with the themes. Only an exact old text is replaced, so a staff
 * edit stays. Returns how many items changed.
 */
export async function fixWeatherMachineText(): Promise<number> {
	const { modifiedCount } = await StoreItemModel.updateMany(
		{
			description: { $in: OLD_WEATHER_MACHINE_TEXTS },
			function: WEATHER_MACHINE.function,
		},
		{ $set: { description: WEATHER_MACHINE.description } }
	);
	if (modifiedCount > 0) {
		invalidateStoreCatalog();
	}
	return modifiedCount;
}
