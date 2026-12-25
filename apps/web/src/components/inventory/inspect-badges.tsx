import { isBrokenWear } from "@hype/contracts/weapon-wear";
import { Badge } from "@hype/ui/components/badge";
import { BookCheckIcon } from "lucide-react";
import { FailChanceBadge } from "@/components/items/fail-chance";
import { GiftGlyph } from "@/components/items/gift-badge";
import { giftLine } from "@/components/items/gift-line";
import { itemKindLabel } from "@/components/items/item-type-info";
import { MvmOnlyBadge } from "@/components/items/mvm-only";
import { useItemPlaces } from "@/components/items/places/use-item-places";
import type { InventoryRow } from "./types";

/**
 * The badges under the name: kind, broken, limited, favourite, book, gift. An Unusual
 * effect has a line of its own above them (#1724).
 */
export function InspectBadges({ item }: { item: InventoryRow }) {
	// The same question as the window's links (#1619): asked once.
	const { data: places } = useItemPlaces(item.itemId, item.id);
	return (
		<>
			<Badge variant="outline">{itemKindLabel(item)}</Badge>
			{isBrokenWear(item.wear) ? (
				<Badge variant="destructive">Broken</Badge>
			) : null}
			<MvmOnlyBadge item={item} />
			<FailChanceBadge item={item} />
			{item.limited ? <Badge>Limited</Badge> : null}
			{item.favourite ? <Badge variant="secondary">Favourite</Badge> : null}
			{(places?.book?.collected ?? item.inBook) ? (
				<Badge className="gap-1" variant="secondary">
					<BookCheckIcon aria-hidden />
					In your book
				</Badge>
			) : null}
			{item.gift ? (
				<Badge className="gap-1" variant="secondary">
					<GiftGlyph className="text-brand-text" />
					{giftLine(item.gift)}
				</Badge>
			) : null}
		</>
	);
}
