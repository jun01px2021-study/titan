// The titles of pets as they are shown (#1949): the pet titles a player has,
// and the one title each pet wears. An item on the pet wins over an earned
// title; ./titles.ts never leaves a pet with both.
import {
	PET_TITLES_LISTED,
	type PetTitleStock,
	type PetTitleView,
} from "@hype/contracts/pets/api";
import { wornEarnedTitle } from "@hype/contracts/pets/earned-titles";
import {
	isPetTitleItemType,
	PET_TITLE_COLOUR,
	PET_TITLE_ITEM_TYPE,
	petTitleText,
} from "@hype/contracts/pets/title-item";
import { titleColourCode } from "@hype/contracts/player-titles";
import { unusualView } from "@hype/contracts/unusual-effect-list";
import { InventoryItemModel, type mongoose, StoreItemModel } from "@hype/db";

import { toItemDefView } from "../catalog";
import { inventoryCopies, withCopy } from "../item-copies";
import type { ClientSession, Id, StoreItemDoc } from "../items";
import { NOT_WRAPPED } from "../wrapped";
import { ON_A_PET } from "./title-slot";
import type { PetRow } from "./views";

type ObjectId = mongoose.Types.ObjectId;

interface TitleRow {
	_id: ObjectId;
	itemId: ObjectId;
	onPet?: ObjectId | null;
	unusual?: number | null;
}

const TITLE_ROW_FIELDS = { itemId: 1, onPet: 1, unusual: 1 } as const;

/** The words, the colour and the effect of a pet title copy. */
const looksOf = (row: Pick<TitleRow, "unusual">, item: StoreItemDoc) => ({
	colour: titleColourCode(item) ?? PET_TITLE_COLOUR,
	text: petTitleText(item.name),
	unusual: unusualView(row.unusual),
});

/** The pet titles a player has, those on a pet first, then the newest. */
export async function petTitleStock(
	userId: Id,
	limit = PET_TITLES_LISTED
): Promise<PetTitleStock[]> {
	const items = new Map(
		(
			await StoreItemModel.find({
				type: { $regex: PET_TITLE_ITEM_TYPE },
			}).lean<StoreItemDoc[]>()
		).map((item) => [String(item._id), item])
	);
	if (items.size === 0) {
		return [];
	}
	const rows = await InventoryItemModel.find(
		{
			itemId: { $in: [...items.values()].map(({ _id }) => _id) },
			userId,
			...NOT_WRAPPED,
		},
		TITLE_ROW_FIELDS
	)
		.sort({ onPet: -1, _id: -1 })
		.limit(limit)
		.lean<TitleRow[]>();
	const copies = await inventoryCopies(
		rows.map(({ _id }) => _id),
		userId
	);
	return rows.flatMap((row) => {
		const item = items.get(String(row.itemId));
		return item
			? {
					...looksOf(row, item),
					id: String(row._id),
					item: withCopy(toItemDefView(item), copies.get(String(row._id))),
					onPet: row.onPet ? String(row.onPet) : null,
				}
			: [];
	});
}

/** The title each of `rows`, pets of `userId`, wears, by pet; none for one without. */
export async function wornPetTitles(
	userId: Id,
	rows: readonly Pick<PetRow, "_id" | "pet">[],
	session?: ClientSession
): Promise<Map<string, PetTitleView>> {
	const worn = new Map<string, PetTitleView>();
	if (rows.length === 0) {
		return worn;
	}
	for (const { _id, pet } of rows) {
		const own = wornEarnedTitle(pet);
		if (own) {
			worn.set(String(_id), {
				colour: own.colour,
				earned: own.key,
				id: null,
				text: own.text,
				unusual: null,
			});
		}
	}
	const titles = await InventoryItemModel.find(
		{
			onPet: { $in: rows.map(({ _id }) => _id), ...ON_A_PET },
			userId,
			...NOT_WRAPPED,
		},
		TITLE_ROW_FIELDS,
		{ session }
	).lean<TitleRow[]>();
	if (titles.length === 0) {
		return worn;
	}
	const items = new Map(
		(
			await StoreItemModel.find(
				{ _id: { $in: titles.map(({ itemId }) => itemId) } },
				null,
				{ session }
			).lean<StoreItemDoc[]>()
		).map((item) => [String(item._id), item])
	);
	for (const title of titles) {
		const item = items.get(String(title.itemId));
		if (item && isPetTitleItemType(item.type)) {
			worn.set(String(title.onPet), {
				...looksOf(title, item),
				earned: null,
				id: String(title._id),
			});
		}
	}
	return worn;
}
