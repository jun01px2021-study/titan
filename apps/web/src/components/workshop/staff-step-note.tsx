"use client";

// What a moderator has to know before accepting an item of a type that an
// accept alone cannot put on sale (#1344): its files go into the game or the
// website first. Nothing for the other types, or once it is reviewed.
import { workshopDecisionOf } from "@hype/contracts/workshop-item-types";
import { buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import { NEW_ITEM_HREF } from "@/components/admin/items/item-pages";
import { SIDE_TITLE } from "@/components/site/section-title";

/** What stands between an accept and the shop, or null. */
function stepOf(itemType: string): string | null {
	const decision = workshopDecisionOf(itemType);
	if (decision?.how === "closed") {
		return `This type is not taken from players. ${decision.reason}`;
	}
	return decision?.how === "form" ? decision.staffStep : null;
}

export function StaffStepNote({
	canMakeItem,
	itemType,
	result,
	submissionId,
}: {
	/** Only the owner role makes store items. */
	canMakeItem: boolean;
	itemType: string;
	result: string;
	submissionId: string;
}) {
	const step = result === "pending" ? stepOf(itemType) : null;
	if (!step) {
		return null;
	}
	return (
		<section className="space-y-3">
			<h2 className={SIDE_TITLE}>Before you accept</h2>
			<div className="space-y-3 rounded-2xl bg-card p-4">
				<p className="text-sm">
					{step} It cannot be accepted from this page: the owner role makes the
					item in the Item Editor with Save and accept.
				</p>
				{canMakeItem ? (
					<Link
						className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
						href={`${NEW_ITEM_HREF}?submission=${submissionId}` as Route}
					>
						Open the Item Editor
					</Link>
				) : null}
			</div>
		</section>
	);
}
