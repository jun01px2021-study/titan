"use client";

import { Sheet, SheetContent } from "@hype/ui/components/sheet";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { type CSSProperties, type ReactNode, useRef } from "react";

/**
 * The sheet of a contract: one step up close, or a campaign's leaderboard. A
 * 420 px sheet from the right on wide screens, a bottom drawer on phones
 * (titan#1329).
 */
export function StepSheet({
	accent,
	children,
	onClose,
	open,
}: {
	accent: string;
	children: ReactNode;
	onClose: () => void;
	open: boolean;
}) {
	const phone = useIsMobile();
	const popupRef = useRef<HTMLDivElement>(null);
	return (
		<Sheet
			onOpenChange={(next) => {
				if (!next) {
					onClose();
				}
			}}
			open={open}
		>
			<SheetContent
				className="gap-0 outline-none data-[side=right]:w-[calc(100%-2*var(--sheet-gap))] data-[side=right]:sm:max-w-[420px]"
				// Focus the sheet itself. The first control inside can be a reward,
				// and focus opens its item card over the whole step.
				initialFocus={popupRef}
				ref={popupRef}
				side={phone ? "bottom" : "right"}
				style={{ "--kind": accent, "--step": accent } as CSSProperties}
			>
				{children}
			</SheetContent>
		</Sheet>
	);
}
