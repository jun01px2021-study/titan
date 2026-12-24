import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";

/** The open round of a table, and the hash that fixes its result. */
export function TableRoundPanel({
	children,
	fairPath,
	hashLabel,
	note,
	round,
	title = "Round",
}: {
	children?: ReactNode;
	/** The fairness page of the game; the hash is added. */
	fairPath: string;
	hashLabel: string;
	/** Goes on with the link "check this round", or what `title` names it. */
	note: string;
	round: { coins: number; hash: string; number: number; publicSeed: string };
	/** What the game calls a round. */
	title?: string;
}) {
	return (
		<Card className="self-start">
			<CardHeader>
				<CardTitle>
					{title} {round.number}
				</CardTitle>
				{round.coins > 0 ? (
					<CardAction className="font-semibold">
						<CurrencyAmount amount={round.coins} currency="luckycoins" />
					</CardAction>
				) : null}
			</CardHeader>
			<CardContent className="space-y-4">
				{children}
				<dl className="space-y-1.5 text-muted-foreground text-xs">
					<div>
						<dt>{hashLabel}</dt>
						<dd className="break-all text-foreground">{round.hash}</dd>
					</div>
					<div>
						<dt>Public seed</dt>
						<dd className="break-all text-foreground">{round.publicSeed}</dd>
					</div>
				</dl>
				<p className="text-muted-foreground text-xs">
					{note}{" "}
					<Link
						className="text-foreground underline underline-offset-2"
						href={`${fairPath}?hash=${round.hash}` as Route}
					>
						check this {title.toLowerCase()}
					</Link>
					.
				</p>
			</CardContent>
		</Card>
	);
}
