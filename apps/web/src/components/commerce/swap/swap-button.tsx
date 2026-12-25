"use client";

import { Button } from "@hype/ui/components/button";
import type { ReactNode } from "react";

import { withCurrency } from "@/components/core/currency-amount";

import type { SwapQuote } from "./quote";

/** The swap card's main button. It keeps its name; why it is off is above it. */
export function SwapButton({
	busy,
	children,
	onClick,
	quote,
	reasonId,
}: {
	busy: boolean;
	children: ReactNode;
	onClick: () => void;
	quote: Pick<SwapQuote, "ready" | "reason">;
	reasonId: string;
}) {
	return (
		<div className="space-y-2">
			<p
				className="px-1 text-sm text-warning empty:hidden"
				id={reasonId}
				role="status"
			>
				{withCurrency(quote.reason)}
			</p>
			<Button
				aria-describedby={quote.reason ? reasonId : undefined}
				busy={busy}
				className="h-12 w-full text-base"
				disabled={!quote.ready}
				onClick={onClick}
				size="lg"
			>
				{children}
			</Button>
		</div>
	);
}
