"use client";

// "Open" on the birthday package (#1525, #2030): it opens over the profile in
// one press. What it needs loads on that press, so a profile's first load
// stays small (gifts/profile-bundle.test.ts).
import { Button } from "@hype/ui/components/button";
import { PackageOpenIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { itemNow, useWishBusy } from "@/components/inventory/item-now";

/** `itemId` is the package's own copy in the player's inventory. */
export function OpenPackage({
	itemId,
	waiting,
}: {
	itemId: string;
	waiting: boolean;
}) {
	const router = useRouter();
	const busy = useWishBusy(itemId);
	return waiting ? (
		<Button
			busy={busy}
			className="bday-gift-button shrink-0 text-[#121212] hover:text-[#121212]"
			onClick={() =>
				itemNow({
					copyId: itemId,
					// The page then says that it was opened.
					onDone: () => router.refresh(),
					want: "now",
				})
			}
			size="sm"
		>
			<PackageOpenIcon /> Open
		</Button>
	) : null;
}
