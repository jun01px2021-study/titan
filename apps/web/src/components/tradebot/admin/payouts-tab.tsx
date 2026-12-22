"use client";

import type {
	BotPayoutList,
	BotPayoutState,
} from "@hype/contracts/bot-exchange";
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Badge } from "@hype/ui/components/badge";
import { Skeleton } from "@hype/ui/components/skeleton";
import { TableCell, TableRow } from "@hype/ui/components/table";
import { useQuery } from "@tanstack/react-query";
import { PauseCircleIcon } from "lucide-react";

import { ConfirmButton } from "@/components/core/confirm-button";
import { QueryError } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { api } from "@/lib/api-client";
import { useAttemptKeys } from "@/lib/attempt-keys";
import { formatDateTime } from "@/lib/format";

import { itemsLabel } from "../panel/view";
import { PlayerName } from "./admin-cells";
import { ADMIN_KEY, canApprove, canTakeBack } from "./admin-rules";
import { type AdminColumn, AdminTable } from "./admin-table";
import { useAdminMutation } from "./use-admin-actions";

const COLUMNS: AdminColumn[] = [
	{ label: "Ordered" },
	{ label: "Player" },
	{ label: "Metal" },
	{ label: "Bot" },
	{ label: "Trade offer" },
	{ label: "" },
];

const STATE: Record<BotPayoutState, string> = {
	approved: "handed to the bot",
	done: "delivered",
	returned: "gems returned",
	review: "needs staff",
	sending: "sending",
	sent: "offer sent",
};

const nothing = () => undefined;

/**
 * Gem withdrawals and what the bot did for them. While the bot does not send
 * (its switch is off, or the start date has not come) there is nothing to
 * press here: staff deliver from the orders page.
 */
export function PayoutsTab() {
	const attempts = useAttemptKeys();
	const { data, error, isPending, refetch } = useQuery({
		queryFn: () => api.get<BotPayoutList>("/api/tradebot/admin/payouts"),
		queryKey: [...ADMIN_KEY, "payouts"],
	});
	const act = async (id: string, action: "approve" | "take-back") => {
		const scope = `${action}:${id}`;
		try {
			await api.post(
				`/api/tradebot/admin/payouts/${id}/${action}`,
				{},
				{ idempotencyKey: attempts.keyFor(scope) }
			);
			attempts.done(scope);
		} catch (e) {
			attempts.settle(scope, e);
			throw e;
		}
	};
	const approve = useAdminMutation(
		(id: string) => act(id, "approve"),
		"Handed to the trade bot",
		nothing
	);
	const takeBack = useAdminMutation(
		(id: string) => act(id, "take-back"),
		"Taken back from the trade bot",
		nothing
	);

	if (isPending) {
		return <Skeleton className="h-64 w-full" />;
	}
	if (!data) {
		return <QueryError error={error} onRetry={() => refetch()} />;
	}
	const busy = approve.isPending || takeBack.isPending;
	return (
		<div className="space-y-3">
			{data.enabled ? (
				<p className="text-muted-foreground text-sm">
					The bot sends up to {itemsLabel("refined", data.maxRefined)} per
					withdrawal, only after staff approve it here.
				</p>
			) : (
				<Alert>
					<PauseCircleIcon />
					<AlertTitle>The bot does not send metal yet</AlertTitle>
					<AlertDescription>
						Sending is switched off and cannot start before{" "}
						{formatDateTime(data.notBefore)}. Deliver withdrawals by hand from
						the orders page, as before.
					</AlertDescription>
				</Alert>
			)}
			<AdminTable
				columns={COLUMNS}
				empty="No open withdrawals."
				rows={data.items.map((row) => (
					<TableRow key={row.id}>
						<TableCell className="text-muted-foreground">
							<RelativeTime date={row.date} />
						</TableCell>
						<TableCell>
							<PlayerName name={row.name} steamId={row.steamId} />
						</TableCell>
						<TableCell className="tabular-nums">
							{itemsLabel("refined", row.refined)}
						</TableCell>
						<TableCell>
							{row.state ? (
								<Badge
									variant={row.state === "review" ? "destructive" : "secondary"}
								>
									{STATE[row.state]}
								</Badge>
							) : (
								<span className="text-muted-foreground">by hand</span>
							)}
							{row.reason ? (
								<div className="text-muted-foreground text-xs">
									{row.reason}
								</div>
							) : null}
						</TableCell>
						<TableCell className="font-mono text-xs">
							{row.tradeOfferId ?? "none"}
						</TableCell>
						<TableCell className="space-x-1 text-right">
							{canApprove(row, data.enabled) ? (
								<ConfirmButton
									confirmLabel="Let the bot send it"
									description={
										row.state === "review"
											? "First look at the bot's sent offers on Steam. Only continue when none of them belongs to this withdrawal."
											: "The bot sends this metal to the player's trade link. Staff still confirm the offer in the Steam app."
									}
									disabled={busy}
									onConfirm={() => approve.mutate(row.id)}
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
									onConfirm={() => takeBack.mutate(row.id)}
									title="Take this withdrawal back from the bot?"
									variant="ghost"
								>
									Take back
								</ConfirmButton>
							) : null}
						</TableCell>
					</TableRow>
				))}
			/>
		</div>
	);
}
