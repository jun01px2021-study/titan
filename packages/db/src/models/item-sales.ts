// Work package: commerce. Shop sales per item, counted in advance (#1631).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/* -------------------------------------------------------------------------- */
/* ItemSales: copies players paid for in the shop, one row per item that sold. */
/* `_id` is the StoreItem. The commerce-item-sales job recounts every row from */
/* the shop purchases (services/commerce/item-sales.ts).                       */
/* -------------------------------------------------------------------------- */
const itemSalesSchema = new Schema(
	{
		_id: { ref: "StoreItem", required: true, type: ObjectId },
		/** When the job last counted the row; an older row is dropped. */
		countedAt: { required: true, type: Date },
		/** The last days with a sale: UTC day `YYYY-MM-DD` and copies. */
		days: {
			default: [],
			type: [
				{
					_id: false,
					day: { required: true, type: String },
					n: { required: true, type: Number },
				},
			],
		},
		total: { required: true, type: Number },
		/** Copies sold in the 7 days before `countedAt`. */
		week: { required: true, type: Number },
	},
	{ collection: "item_sales", versionKey: false }
);

export const ItemSalesModel = defineModel("ItemSales", itemSalesSchema);
export type ItemSalesRow = InferSchemaType<typeof itemSalesSchema>;
