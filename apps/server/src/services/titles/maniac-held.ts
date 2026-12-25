// The Maniac titles players hold now (#779), for a profile and for the
// Discord roles. Read from the open title grants, so staff-given ones count.
import { MANIAC_TITLES, maniacTitleOfKey } from "@hype/contracts/maniac-titles";
import type { HeldManiacTitle } from "@hype/contracts/titles";
import { type mongoose, TitleGrantModel } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;

const ORDER: ReadonlyMap<string, number> = new Map(
	MANIAC_TITLES.map((title, i) => [title.id, i])
);
const place = (title: HeldManiacTitle) => ORDER.get(title.id) ?? 0;

/** User id → their Maniac titles: Titan first, then modes, then classes. */
export async function heldManiacTitles(
	userIds: readonly ObjectId[]
): Promise<Map<string, HeldManiacTitle[]>> {
	const grants = await TitleGrantModel.find(
		{
			key: { $in: MANIAC_TITLES.map((title) => title.key) },
			removedAt: { $type: "null" },
			userId: { $in: [...userIds] },
		},
		{ grantedAt: 1, key: 1, userId: 1 }
	).lean<{ grantedAt: Date; key: string; userId: ObjectId }[]>();
	const held = new Map<string, HeldManiacTitle[]>();
	for (const grant of grants) {
		const title = maniacTitleOfKey(grant.key);
		if (title) {
			const user = String(grant.userId);
			const since = grant.grantedAt.toISOString();
			const mine = held.get(user) ?? [];
			mine.push({ id: title.id, name: title.name, since });
			held.set(user, mine);
		}
	}
	for (const mine of held.values()) {
		mine.sort((a, b) => place(a) - place(b));
	}
	return held;
}
