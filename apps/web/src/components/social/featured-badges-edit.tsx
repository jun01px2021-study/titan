"use client";

// The button that opens the picker of your profile header's badge row (#1430):
// beside the row, and on the medals page (#769).
import { Button } from "@hype/ui/components/button";
import { PencilIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import type { PickerCoin } from "./featured-badges-picker";
import type { StaffLevels } from "./profile-medals-staff";

/** Loaded on first open: other players never need it. */
const FeaturedBadgesPicker = dynamic(
	() => import("./featured-badges-picker").then((m) => m.FeaturedBadgesPicker),
	{ ssr: false }
);

export function FeaturedBadgesEdit({
	bare,
	label = "Feature your badges",
	...picker
}: {
	/** No row beside it: the button says what it is for. */
	bare: boolean;
	coins: PickerCoin[];
	/** The words of a bare button. */
	label?: string;
	levels: StaffLevels;
	medalsFirst?: boolean;
	saved: readonly string[];
	steamId: string;
}) {
	const [open, setOpen] = useState(false);
	const [opened, setOpened] = useState(false);
	return (
		<>
			<Button
				aria-label={bare ? undefined : "Edit featured badges"}
				onClick={() => {
					setOpened(true);
					setOpen(true);
				}}
				size={bare ? "sm" : "icon-sm"}
				title="Edit featured badges"
				variant={bare ? "outline" : "ghost"}
			>
				<PencilIcon />
				{bare ? label : null}
			</Button>
			{opened ? (
				<FeaturedBadgesPicker {...picker} onOpenChange={setOpen} open={open} />
			) : null}
		</>
	);
}
