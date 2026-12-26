"use client";

import type { InventoryOwner } from "@hype/contracts/inventory";
import { Button } from "@hype/ui/components/button";
import { ExpandIcon } from "lucide-react";
import {
	openBadgeWindow,
	preloadBadgeWindow,
} from "@/components/badges/badge-window-store";
import { useProfileMedals } from "@/components/social/use-profile-medals";
import { CopyLevel, CopyStyles } from "@/components/styles/copy-styles";
import { useT } from "@/i18n/provider";
import { toast } from "@/lib/toast";

import { medalItemRequest } from "./medal-inspect";

/**
 * Opens a medal of the Inventory in the view its owner's profile uses (#1546).
 * The item window closes first, so closing the medal lands on the same spot of
 * the Inventory. In a chunk of its own: it brings the medals and their art.
 */
export function MedalInspectButton({
	copyId,
	id,
	onOpen,
	owner,
}: {
	/** The copy it was opened from: its level and styles show (#1678). */
	copyId: string;
	/** The medal's id in the collection. */
	id: string;
	onOpen: () => void;
	owner: InventoryOwner;
}) {
	const t = useT();
	const { failed, sources } = useProfileMedals(owner.steamId);
	const inspect = () => {
		// Without the levels, a medal the player has would read as not earned.
		const request =
			sources?.levels &&
			medalItemRequest(id, sources, owner.isOwner ? t("You") : owner.name, {
				after: <CopyLevel copyId={copyId} />,
				extra: <CopyStyles copyId={copyId} />,
			});
		if (!request) {
			toast.error(t("This medal did not load. Open the item again to retry."));
			return;
		}
		onOpen();
		openBadgeWindow(request);
	};
	return (
		<Button
			disabled={!(sources || failed)}
			onClick={inspect}
			onFocus={preloadBadgeWindow}
			onPointerEnter={preloadBadgeWindow}
			size="sm"
		>
			<ExpandIcon />
			{t("Inspect")}
		</Button>
	);
}
