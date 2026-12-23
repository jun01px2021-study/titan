"use client";

import type {
	BotPayoutRow,
	BotPayoutState,
} from "@hype/contracts/bot-exchange";
import { Badge } from "@hype/ui/components/badge";
import { TableCell, TableRow } from "@hype/ui/components/table";
import type { ReactNode } from "react";
import { ConfirmButton } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { RelativeTime } from "@/components/site/relative-time";

import { itemsLabel } from "../panel/view";
import { PlayerName } from "./admin-cells";
import { canApprove, canTakeBack } from "./admin-rules";

const STATE: Record<BotPayoutState, string> = {
	approved: "handed to the bot",
	done: "delivered",
	returned: "gems returned",
	review: "needs staff",
	sending: "sending",
	sent: "offer sent",
};

/** What the player owes from payments that were taken back, or null. */
function owedAmounts({ credits, gems }: BotPayoutRow["owed"]): ReactNode {
	if (credits <= 0 && gems <= 0) {
		return null;
	}
	return (
		<>
			{credits > 0 ? (
				<CurrencyAmount amount={credits} currency="credits" />
			) : null}
			{credits > 0 && gems > 0 ? " and " : null}
			{gems > 0 ? <CurrencyAmount amount={gems} currency="gems" /> : null}
		</>
	);
}

function PlayerFlags({ row }: { row: BotPayoutRow }) {
	const owed = owedAmounts(row.owed);
	return (
		<>
			{row.banned ? <Badge variant="destructive">banned</Badge> : null}
			{owed ? (
				<div className="text-destructive text-xs">owes {owed}</div>
			) : null}
		</>
	);
}

function BotState({ row }: { row: BotPayoutRow }) {
	return (
		<>
			{row.state ? (
				<Badge variant={row.state === "review" ? "destructive" : "secondary"}>
					{STATE[row.state]}
				</Badge>
			) : (
				<span className="text-muted-foreground">by hand</span>
			)}
			{row.reason ? (
				<div className="text-muted-foreground text-xs">{row.reason}</div>
			) : null}
			{row.steamCheck ? (
				<div className="max-w-60 whitespace-normal text-xs">
					Check the bot's sent offers on Steam, then close it from the orders
					page.
				</div>
			) : null}
		</>
	);
}

/** What staff should know about the player before the bot sends the metal. */
function approveText(row: BotPayoutRow): ReactNode {
	const owed = owedAmounts(row.owed);
	return (
		<>
			{row.banned ? "This player is banned. " : null}
			{owed ? <>This player owes {owed}. </> : null}
			The bot sends this metal to the player's trade link. Staff still confirm
			the offer in the Steam app.
		</>
	);
}

export function PayoutRow({
	busy,
	enabled,
	onApprove,
	onTakeBack,
	row,
}: {
	busy: boolean;
	enabled: boolean;
	onApprove: () => void;
	onTakeBack: () => void;
	row: BotPayoutRow;
}) {
	return (
		<TableRow>
			<TableCell className="text-muted-foreground">
				<RelativeTime date={row.date} />
			</TableCell>
			<TableCell>
				<PlayerName name={row.name} steamId={row.steamId} />
				<PlayerFlags row={row} />
			</TableCell>
			<TableCell className="tabular-nums">
				{itemsLabel("refined", row.refined)}
			</TableCell>
			<TableCell>
				<BotState row={row} />
			</TableCell>
			<TableCell className="font-mono text-xs">
				{row.offerIds.length > 0
					? row.offerIds.map((id) => <div key={id}>{id}</div>)
					: "none"}
			</TableCell>
			<TableCell className="space-x-1 text-right">
				{canApprove(row, enabled) ? (
					<ConfirmButton
						confirmLabel="Let the bot send it"
						description={approveText(row)}
						disabled={busy}
						onConfirm={onApprove}
						title={`Send ${itemsLabel("refined", row.refined)} to ${row.name || row.steamId}?`}
					>
						Approve
					</ConfirmButton>
				) : null}
				{canTakeBack(row) ? (
					<ConfirmButton
						confirmLabel="Take back"
						description="The withdrawal goes back to staff. The player's gems stay spent until it is delivered or refunded."
						disabled={busy}
						onConfirm={onTakeBack}
						title="Take this withdrawal back from the bot?"
						variant="ghost"
					>
						Take back
					</ConfirmButton>
				) : null}
			</TableCell>
		</TableRow>
	);
}
