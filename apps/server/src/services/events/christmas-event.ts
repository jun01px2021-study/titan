// Christmas Day on the game servers (#1611, titan-seasonal/christmas.sp) as an
// event of the calendar, so it is announced like every other one: "coming up"
// and "starting now", in game (#402) and on Discord. Same times as the plugin:
// all the time it is 25 December somewhere. Its id is made from the year, so it
// is added once, and what staff change or delete stays that way.
import { EventModel, mongoose } from "@hype/db";

import { absoluteSiteUrl } from "../../lib/site";

const DECEMBER = 11;

/** The whole text until 24 December 2026 (#1892). */
export const FIRST_CHRISTMAS_TEXT =
	"It is 25 December somewhere in the world, so our game servers say Merry Christmas in the sky above the map. Join a server and look up!";

/** Whole addresses: Discord shows the picture and the text as well. */
const christmasLook = () => ({
	banner: absoluteSiteUrl("/themes/smissmas-eve/day.webp"),
	description: `${FIRST_CHRISTMAS_TEXT}

[Secret Santa](${absoluteSiteUrl("/secret-santa")}) gifts open on 25 December at 08:00 SGT, and the last door of the [Advent calendar](${absoluteSiteUrl("/advent")}) gives 1 month of Titan+.`,
});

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
			...christmasLook(),
			_id,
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

/**
 * Gives an event added with the first, short text its picture and its fuller
 * text (#1892). One that staff gave a text or a picture stays as it is.
 */
export async function dressChristmasEvent(now = new Date()): Promise<boolean> {
	const { modifiedCount } = await EventModel.updateOne(
		{
			_id: christmasEventId(now.getUTCFullYear()),
			banner: { $in: ["", null] },
			description: FIRST_CHRISTMAS_TEXT,
		},
		{ $set: christmasLook() }
	);
	return modifiedCount > 0;
}
