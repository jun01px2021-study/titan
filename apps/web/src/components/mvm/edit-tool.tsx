"use client";

import { Button } from "@hype/ui/components/button";
import type { LucideIcon } from "lucide-react";

import { Tip } from "@/components/mvm/options/tip";
import { TOUCH_ICON } from "./touch";

/** An icon button of the editing bar (#1618), with its name in the tip. */
export function Tool({
	disabled,
	icon: Icon,
	label,
	onClick,
	tip,
}: {
	disabled?: boolean;
	icon: LucideIcon;
	label: string;
	onClick: () => void;
	tip: string;
}) {
	return (
		<Tip text={tip}>
			<Button
				aria-label={label}
				className={TOUCH_ICON}
				disabled={disabled}
				onClick={onClick}
				size="icon"
				variant="outline"
			>
				<Icon />
			</Button>
		</Tip>
	);
}
