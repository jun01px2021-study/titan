"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { BoxIcon } from "lucide-react";

/**
 * Opens one 3D view on purpose while low performance mode shows its still
 * picture (hooks/use-lite.ts `useStill3d`). It lies in the middle of the
 * nearest positioned box, as a play button does; `className` can move it.
 */
export function ShowIn3dButton({
	className,
	compact = false,
	label = "Show in 3D",
	onClick,
}: {
	className?: string;
	/** The icon alone, for a small picture. */
	compact?: boolean;
	/** What the icon alone says, where one page has several of them. */
	label?: string;
	onClick: () => void;
}) {
	return (
		<Button
			aria-label={compact ? label : undefined}
			className={cn(
				"absolute inset-0 z-10 m-auto shadow-sm",
				!compact && "w-fit",
				className
			)}
			data-show-3d=""
			onClick={onClick}
			size={compact ? "icon-sm" : "sm"}
			title={compact ? label : undefined}
			type="button"
			variant="secondary"
		>
			<BoxIcon aria-hidden="true" />
			{compact ? null : "Show in 3D"}
		</Button>
	);
}
