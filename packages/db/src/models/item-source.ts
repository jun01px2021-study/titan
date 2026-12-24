// How an item was earned, as the item history, the drops feed and the new items
// inbox keep it (`ItemSource`, @hype/contracts/item-source, #1963). Written once
// with the item. `kind` is no enum: `readSource` drops one it does not know.
import { Schema } from "mongoose";

export const itemSourceFields = new Schema(
	{
		/** The contract, campaign or contest, for its link. */
		id: { type: String },
		kind: { required: true, type: String },
		/** Its name as it was then. */
		name: { type: String },
		/** Levels, a day, hours, a week and a place… */
		numbers: { default: undefined, type: [Number] },
		/** The game server it was found on. */
		server: { type: String },
	},
	// `id` is a field here, not the shortcut for `_id`.
	{ _id: false, id: false }
);
