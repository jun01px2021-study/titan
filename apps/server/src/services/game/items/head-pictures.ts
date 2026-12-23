// The robot heads kept before #1718 all show the bounty heads' golden plaque;
// new ones are made with the picture of their own model (./heads.ts). Run once
// by scripts/backfill-robot-head-pictures.ts; safe to run again. A picture
// somebody picked by hand stays.
import {
	type RobotHeadKind,
	robotHeadPicture,
} from "@hype/contracts/robot-heads";
import { StoreItemModel } from "@hype/db";
import { ROBOT_HEAD_ITEM_TYPE } from "@hype/game-contract";

import { invalidateItemCaches } from "../../inventory/staff-items/audit";

const OLD_PICTURE = "art/items/bounty-head.webp";
/** `head:<size>:<classType>`, or `head:buster` (robotHeadKey in ./heads.ts). */
const HEAD_KEY = /^head:(?:(robot|giant|boss):([1-9])|buster)$/;

export interface HeadPicture {
	image: string;
	name: string;
}

/** The heads that still show the plaque, with the picture each gets. */
export async function giveHeadPictures(write: boolean): Promise<HeadPicture[]> {
	const defs = await StoreItemModel.find(
		{ image: OLD_PICTURE, type: ROBOT_HEAD_ITEM_TYPE },
		{ name: 1, weaponKey: 1 }
	)
		.sort({ name: 1 })
		.lean();
	const rows = defs.flatMap(({ _id, name, weaponKey }) => {
		const key = HEAD_KEY.exec(weaponKey ?? "");
		if (!key) {
			return [];
		}
		const kind = (key[1] ?? "buster") as RobotHeadKind;
		return [{ _id, image: robotHeadPicture(kind, Number(key[2] ?? 0)), name }];
	});
	if (write && rows.length > 0) {
		await StoreItemModel.bulkWrite(
			rows.map(({ _id, image }) => ({
				updateOne: {
					filter: { _id, image: OLD_PICTURE },
					update: { $set: { image } },
				},
			}))
		);
		invalidateItemCaches();
	}
	return rows.map(({ image, name }) => ({ image, name }));
}
