"use client";

import dynamic from "next/dynamic";

import { PickerShell } from "@/components/admin/pickers/picker-shell";

import { Note } from "./event-contract-lists";
import type { PublicProfile } from "./types";

/** Loaded when the dialog opens. */
const CoHostSearch = dynamic(
	() => import("./event-co-host-search").then((m) => m.CoHostSearch),
	{ loading: () => <Note>Loading players</Note>, ssr: false }
);

/** The dialog (a bottom sheet on a phone) to pick one co-host. */
export function CoHostPicker({
	onOpenChange,
	onPick,
	open,
	taken,
}: {
	onOpenChange: (open: boolean) => void;
	onPick: (player: PublicProfile) => void;
	open: boolean;
	/** User ids not to offer: the main host and who is on the list already. */
	taken: string[];
}) {
	return (
		<PickerShell
			description="They can edit the event with you."
			onOpenChange={onOpenChange}
			open={open}
			title="Add a co-host"
		>
			<CoHostSearch onPick={onPick} taken={taken} />
		</PickerShell>
	);
}
