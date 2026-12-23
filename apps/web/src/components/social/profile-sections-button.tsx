"use client";

// "Reorder sections" at the end of your own profile's left column (#1613).
import type { ProfileSection } from "@hype/contracts/profile-sections";
import { Button } from "@hype/ui/components/button";
import { ArrowUpDownIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

/** Loaded on first open: other players never need it. */
const ProfileSectionsEditor = dynamic(
	() =>
		import("./profile-sections-editor").then((m) => m.ProfileSectionsEditor),
	{ ssr: false }
);

export function ProfileSectionsButton({
	empty,
	order,
}: {
	/** The sections with nothing to show now. */
	empty: readonly ProfileSection[];
	/** Every section, in the order the profile has them. */
	order: readonly ProfileSection[];
}) {
	const [open, setOpen] = useState(false);
	const [opened, setOpened] = useState(false);
	return (
		<>
			<Button
				// Last on the page on a phone: room to scroll it clear of the
				// buttons that float over the bottom.
				className="mb-20 w-full lg:mb-0"
				onClick={() => {
					setOpened(true);
					setOpen(true);
				}}
				size="sm"
				variant="outline"
			>
				<ArrowUpDownIcon aria-hidden="true" data-icon="inline-start" />
				Reorder sections
			</Button>
			{opened ? (
				<ProfileSectionsEditor
					empty={empty}
					onOpenChange={setOpen}
					open={open}
					order={order}
				/>
			) : null}
		</>
	);
}
