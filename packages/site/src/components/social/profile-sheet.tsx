"use client";

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { ProfileHoverBody } from "./profile-hover-body";
import { onProfileSheetOpen } from "./profile-sheet-store";

/**
 * The profile card on a phone (#808): a bottom sheet of at most half the
 * screen whose content scrolls inside. It closes when a link in it opens
 * another page. Loaded on its own, after the page (profile-hover.tsx).
 */
export function ProfileSheet() {
	const [open, setOpen] = useState(false);
	const [steamId, setSteamId] = useState<string | null>(null);
	const pathname = usePathname();
	useEffect(
		() =>
			onProfileSheetOpen((id) => {
				setSteamId(id);
				setOpen(true);
			}),
		[]
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new page closes the sheet.
	useEffect(() => {
		setOpen(false);
	}, [pathname]);
	return (
		<BottomSheet onOpenChange={setOpen} open={open} title="Profile">
			<SheetBody className="p-0 [&>.player-card]:min-h-full">
				{steamId ? <ProfileHoverBody steamId={steamId} /> : null}
			</SheetBody>
		</BottomSheet>
	);
}
