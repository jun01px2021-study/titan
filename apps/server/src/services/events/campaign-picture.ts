// The picture of an event that has no banner: the one of its own campaign
// (#2412). Staff see the empty banner in the edit form and in their list.
import { ChallengeSetModel } from "@hype/db";
import type { ObjectIdT } from "./types";

interface BannerEvent {
	_id: ObjectIdT;
	banner?: string | null;
	parentId?: ObjectIdT | null;
}

/** A campaign belongs to the first event of a series. */
const rootOf = (event: BannerEvent) => event.parentId ?? event._id;

/** The banner of each event, else its campaign's picture, else "". */
export async function bannersOf<E extends BannerEvent>(
	events: E[]
): Promise<(event: E) => string> {
	const plain = events.filter((e) => !e.banner);
	const sets =
		plain.length > 0
			? await ChallengeSetModel.find({
					eventId: { $in: plain.map(rootOf) },
					image: { $gt: "" },
				})
					.select("eventId image")
					.lean()
			: [];
	const pictures = new Map(sets.map((s) => [String(s.eventId), s.image]));
	return (event) => event.banner || pictures.get(String(rootOf(event))) || "";
}
