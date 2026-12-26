"use client";

import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { FlagIcon } from "lucide-react";

import { staffPlayerHref } from "@/components/admin/kit/person";
import { CurrencyText } from "@/components/core/currency-amount";
import { PlayerLink } from "@/components/social/profile-hover";

import type { AdminKeyOrder, AdminKeyPayment } from "../types";
import {
	canClose,
	canFulfil,
	canRevoke,
	refundSummary,
	STATUS_VARIANT,
} from "./admin-rules";

/** Name over SteamID64; with `userId` the name leads to their staff page. */
export function PlayerName({
	name,
	steamId,
	userId,
}: {
	name: string;
	steamId: string;
	userId?: string | null;
}) {
	const shown = name || "No name";
	return (
		<>
			<div className="font-medium">
				{userId ? (
					<PlayerLink
						className="hover:underline"
						href={staffPlayerHref(userId)}
						steamId={steamId}
					>
						{shown}
					</PlayerLink>
				) : (
					shown
				)}
			</div>
			<div className="font-mono text-muted-foreground text-xs">{steamId}</div>
		</>
	);
}

export const PlayerCell = ({
	row,
}: {
	row: AdminKeyOrder | AdminKeyPayment;
}) => (
	<PlayerName name={row.user.name} steamId={row.steamId} userId={row.userId} />
);

/** Status badge plus the stuck and refunded flags and the last decline. */
export function OrderStatus({ order }: { order: AdminKeyOrder }) {
	return (
		<>
			<Badge variant={STATUS_VARIANT[order.status]}>{order.status}</Badge>{" "}
			{order.stuck ? <Badge variant="destructive">stuck</Badge> : null}
			{order.refundedAt ? <Badge variant="destructive">refunded</Badge> : null}
			{order.lastDecline ? (
				<div className="text-muted-foreground text-xs">
					last {order.lastDecline.kind}: {order.lastDecline.code}
				</div>
			) : null}
		</>
	);
}

export function OrderActions({
	order,
	onClose,
	onFulfil,
}: {
	onClose: () => void;
	onFulfil: () => void;
	order: AdminKeyOrder;
}) {
	return (
		<>
			{canFulfil(order.status) ? (
				<Button onClick={onFulfil} size="sm" variant="outline">
					Manual fulfil
				</Button>
			) : null}
			{canClose(order.status) ? (
				<Button onClick={onClose} size="sm" variant="outline">
					Close
				</Button>
			) : null}
		</>
	);
}

export function RefundState({ payment }: { payment: AdminKeyPayment }) {
	const { refund } = payment;
	if (!refund) {
		return <>—</>;
	}
	const { badge, revoked } = refundSummary(payment);
	return (
		<span title={refund.note}>
			<Badge variant="destructive">{badge}</Badge>{" "}
			<CurrencyText>{revoked}</CurrencyText>
		</span>
	);
}

export function PaymentActions({
	payment,
	onFlag,
	onRevoke,
}: {
	onFlag: () => void;
	onRevoke: () => void;
	payment: AdminKeyPayment;
}) {
	if (!payment.refund) {
		return (
			<Button onClick={onFlag} size="sm" variant="outline">
				<FlagIcon data-icon="inline-start" />
				Flag refund
			</Button>
		);
	}
	return canRevoke(payment) ? (
		<Button onClick={onRevoke} size="sm" variant="outline">
			Take back
		</Button>
	) : null;
}
