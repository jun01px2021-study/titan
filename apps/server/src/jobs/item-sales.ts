// The shop's sold counts per item (#1631, services/commerce/item-sales.ts),
// counted from the orders every ten minutes so no page has to.
import { countItemSales } from "../services/commerce/item-sales";
import { defineJob } from "./types";

export const itemSalesCount = defineJob({
	name: "commerce-item-sales",
	run: () => countItemSales(),
	runOnStart: true,
	schedule: "*/10 * * * *",
});
