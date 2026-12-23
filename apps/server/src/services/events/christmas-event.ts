// Christmas Day on the game servers (#1611, titan-seasonal/christmas.sp) as an
// event of the calendar, so it is announced like every other one: "coming up"
// and "starting now", in game (#402) and on Discord. Same times as the plugin:
// all the time it is 25 December somewhere. Its id is made from the year, so it
// is added once, and what staff change or delete stays that way.
import { EventModel, mongoose } from "@hype/db";

const DECEMBER = 11;

export const christmasEventId = (year: number) =>
	new mongoose.Types.ObjectId(`1611${year}`.padStart(24, "0"));

/** Adds this year's event in December, until it is over. True when added. */
export async function addChristmasEvent(now = new Date()): Promise<boolean> {
	const year = now.getUTCFullYear();
	const endAt = new Date(Date.UTC(year, DECEMBER, 26, 12));
	const _id = christmasEventId(year);
	if (
		now.getUTCMonth() !== DECEMBER ||
		now >= endAt ||
		(await EventModel.exists({ _id }))
	) {
		return false;
	}
	try {
		await EventModel.create({
			_id,
			description:
				"It is 25 December somewhere in the world, so our game servers say Merry Christmas in the sky above the map. Join a server and look up!",
			endAt,
			rsvpCounts: {},
			startAt: new Date(Date.UTC(year, DECEMBER, 24, 10)),
			title: "Christmas Day on our servers",
		});
		return true;
	} catch (error) {
		// The other instance added it at the same moment.
		if ((error as { code?: number }).code === 11_000) {
			return false;
		}
		throw error;
	}
}
