import { Badge } from "@hype/ui/components/badge";

import { STATUS_LABEL } from "./format";
import type { OrderStatus } from "./types";

/** Rarity dot + name (shared across packages). */
export { QualityTag } from "@/components/items/item-image";

const STATUS_VARIANT: Record<
	OrderStatus,
	"default" | "secondary" | "outline" | "destructive"
> = {
	awaiting_payment: "outline",
	awaiting_trade: "secondary",
	cancelled: "outline",
	delivered: "default",
	failed: "destructive",
	pending: "secondary",
	refunded: "outline",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
	return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>;
}
