"use client";

import type { CatalogItemStatus } from "@hype/contracts/item-catalog";
import type { CatalogWay } from "@hype/contracts/item-catalog-schemas";
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";

import { WayGroups } from "./way-groups";

/** Every way to get an item, in the shared drawer of a phone. */
export function WaysSheet({
	name,
	onOpenChange,
	open,
	status,
	ways,
}: {
	name: string;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	status: CatalogItemStatus;
	ways: readonly CatalogWay[];
}) {
	return (
		<BottomSheet
			onOpenChange={onOpenChange}
			open={open}
			title={`How to get ${name}`}
		>
			<SheetBody className="px-4 pb-4">
				<WayGroups status={status} ways={ways} />
			</SheetBody>
		</BottomSheet>
	);
}
