"use client";

import { Button } from "@hype/ui/components/button";
import { BookCheckIcon } from "lucide-react";

/** Opens the Auto slot window (#1772), for the whole book or one section. */
export function AutoSlotButton({
	onClick,
	section,
}: {
	onClick: () => void;
	/** Title of the section it starts with. */
	section?: string;
}) {
	return (
		<Button
			aria-label={section ? `Auto slot ${section}` : undefined}
			onClick={onClick}
			size="sm"
			variant="outline"
		>
			<BookCheckIcon />
			Auto slot
		</Button>
	);
}
