"use client";

// Staff actions on exchange orders (deliver, fail, refund) with a server
// preview of what each one touches, shared by the queue and the per-player view.
import {
	unmetRequirementsText,
	type WithdrawalRequirementFacts,
} from "@hype/contracts/withdrawal-limits";
import { Button } from "@hype/ui/components/button";
import { Checkbox } from "@hype/ui/components/checkbox";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckIcon, Undo2Icon, XIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { ADMIN_ORDERS_KEY } from "@/lib/live/query-keys";
import { toast } from "@/lib/toast";
import { formatRefined, SCRAP_PER_REFINED } from "./format";
import type { OrderStatus, OrderType } from "./types";
import { toastError } from "./use-api-error";

type Action = "deliver" | "fail" | "refund";

export const amountLabel = (type: OrderType, amount: number) =>
	type === "Withdraw Gems"
		? `${formatRefined(amount / SCRAP_PER_REFINED)} Ref (${formatNumber(amount)} scrap)`
		: `${formatNumber(amount)} ${type === "Buy Keys" ? "keys" : "ref"}`;

interface OrderTarget {
	orderId?: string;
	type?: OrderType;
	userId?: string;
}

/** A withdrawal the trade bot may have made an offer for. */
interface SteamCheck {
	id: string;
	offerIds: string[];
	reason: string | null;
}

/** A withdrawal whose player does not meet the requirements now. */
interface UnmetWithdrawal {
	id: string;
	missing: WithdrawalRequirementFacts[];
}

interface OrdersPreview {
	count: number;
	refundGems: number;
	steamCheck: SteamCheck[];
	types: string[];
	unmet: UnmetWithdrawal[];
}

/** What the staff member confirmed in the dialog, for the server to check. */
export interface OrderConfirmations {
	checkedOnSteam: boolean;
	/** What was not met, by order, when staff ticked "Deliver it anyway". */
	seenRequirements: (Pick<WithdrawalRequirementFacts, "key" | "state"> & {
		orderId: string;
	})[];
}

export function useOrderAction(onDone: () => void) {
	return useMutation({
		mutationFn: ({
			action,
			confirmed,
			target,
		}: {
			action: Action;
			confirmed: OrderConfirmations;
			target: OrderTarget;
		}) =>
			api.post<{ refundedGems: number; updated: number }>(
				`/api/commerce/admin/orders/${action}`,
				{ ...target, ...confirmed }
			),
		onError: (e) => toastError(e),
		onSuccess: (res) => {
			toast.success(
				`${res.updated} order(s) updated${res.refundedGems ? `, ${formatNumber(res.refundedGems)} gems refunded` : ""}`
			);
			onDone();
		},
	});
}

/** What is not met of each order, as the server compares it. */
const requirementsShown = (
	unmet: UnmetWithdrawal[]
): OrderConfirmations["seenRequirements"] =>
	unmet.flatMap(({ id, missing }) =>
		missing.map(({ key, state }) => ({ key, orderId: id, state }))
	);

const ACTION_VERB: Record<Action, string> = {
	deliver: "Mark delivered",
	fail: "Mark failed",
	refund: "Refund",
};

/** What the action will touch, from the server (count, types, gems refunded). */
function previewText(
	action: Action,
	data: OrdersPreview | undefined,
	failed: boolean
): ReactNode {
	if (!data) {
		return failed
			? "Could not load the affected orders."
			: "Counting the affected orders…";
	}
	return (
		<>
			{data.count} order(s) ({data.types.join(", ") || "none"}) will change.
			{action === "refund" ? (
				<>
					{" "}
					<CurrencyAmount amount={data.refundGems} currency="gems" /> are
					refunded.
				</>
			) : null}
			{action === "deliver"
				? " Only confirm once the items were actually sent."
				: null}
		</>
	);
}

/** Something staff must read and tick before the action goes through. */
function MustConfirm({
	checked,
	children,
	label,
	onChange,
}: {
	checked: boolean;
	children: ReactNode;
	label: string;
	onChange: (checked: boolean) => void;
}) {
	const id = useId();
	return (
		<div className="space-y-2 rounded-lg bg-tint p-3 text-sm">
			{children}
			<label className="flex items-center gap-2" htmlFor={id}>
				<Checkbox
					checked={checked}
					id={id}
					onCheckedChange={(next) => onChange(next === true)}
				/>
				{label}
			</label>
		</div>
	);
}

/** The player does not meet the requirements: staff say that they saw it. */
function UnmetField({
	checked,
	onChange,
	unmet,
}: {
	checked: boolean;
	onChange: (checked: boolean) => void;
	unmet: UnmetWithdrawal[];
}) {
	const lines = [
		...new Set(unmet.map((u) => unmetRequirementsText(u.missing))),
	];
	return (
		<MustConfirm
			checked={checked}
			label="Deliver it anyway"
			onChange={onChange}
		>
			<p>
				{unmet.length === 1
					? "This player does not meet the withdrawal requirements:"
					: `This player does not meet the requirements for ${unmet.length} withdrawals:`}
			</p>
			<ul className="max-h-32 space-y-1 overflow-y-auto text-destructive text-xs">
				{lines.map((line) => (
					<li key={line}>{line}</li>
				))}
			</ul>
			<p className="text-muted-foreground text-xs">
				Delivering it anyway is written to the staff log.
			</p>
		</MustConfirm>
	);
}

/** The bot may have sent something already: staff look on Steam first. */
function SteamCheckField({
	checked,
	checks,
	onChange,
}: {
	checked: boolean;
	checks: SteamCheck[];
	onChange: (checked: boolean) => void;
}) {
	return (
		<MustConfirm
			checked={checked}
			label="I checked on Steam"
			onChange={onChange}
		>
			<p>
				The trade bot may have made an offer for{" "}
				{checks.length === 1 ? "this withdrawal" : "these withdrawals"}. Look at
				the bot's sent offers on Steam: none may be open or accepted.
			</p>
			<ul className="max-h-32 space-y-1 overflow-y-auto text-muted-foreground text-xs">
				{checks.map((c) => (
					<li key={c.id}>
						{c.offerIds.length > 0
							? `Offer ${c.offerIds.join(", ")}`
							: "Offer number unknown"}
						{c.reason ? ` (${c.reason})` : ""}
					</li>
				))}
			</ul>
		</MustConfirm>
	);
}

function OrderActionButton({
	action,
	disabled,
	icon,
	onConfirm,
	target,
	title,
}: {
	action: Action;
	disabled: boolean;
	icon: ReactNode;
	onConfirm: (confirmed: OrderConfirmations) => void;
	target: OrderTarget;
	title: string;
}) {
	const [open, setOpen] = useState(false);
	const [checked, setChecked] = useState(false);
	/** The requirements staff ticked. A newer list has to be ticked again. */
	const [ticked, setTicked] = useState<string | null>(null);
	const { data, error } = useQuery({
		enabled: open,
		queryFn: () =>
			api.get<OrdersPreview>("/api/commerce/admin/orders/preview", {
				action,
				...target,
			}),
		queryKey: [...ADMIN_ORDERS_KEY, "preview", action, target],
		staleTime: 0,
	});
	const checks = data?.steamCheck ?? [];
	const unmet = data?.unmet ?? [];
	const shown = JSON.stringify(unmet);
	const override = ticked === shown;
	const unconfirmed =
		(checks.length > 0 && !checked) || (unmet.length > 0 && !override);
	return (
		<ConfirmDialog
			body={
				<div className="space-y-2 empty:hidden">
					{checks.length > 0 ? (
						<SteamCheckField
							checked={checked}
							checks={checks}
							onChange={setChecked}
						/>
					) : null}
					{unmet.length > 0 ? (
						<UnmetField
							checked={override}
							onChange={(next) => setTicked(next ? shown : null)}
							unmet={unmet}
						/>
					) : null}
				</div>
			}
			confirmDisabled={unconfirmed}
			confirmLabel={ACTION_VERB[action]}
			description={previewText(action, data, Boolean(error))}
			destructive={action !== "deliver"}
			onConfirm={() =>
				onConfirm({
					checkedOnSteam: checked,
					seenRequirements: override ? requirementsShown(unmet) : [],
				})
			}
			onOpenChange={(next) => {
				setOpen(next);
				setChecked(false);
				setTicked(null);
			}}
			open={open}
			title={`${ACTION_VERB[action]}?`}
			trigger={
				<Button
					aria-label={title}
					disabled={disabled}
					size="icon-sm"
					title={title}
					variant={action === "refund" ? "destructive" : "outline"}
				/>
			}
		>
			{icon}
		</ConfirmDialog>
	);
}

export function ActionButtons({
	onAction,
	pending,
	status,
	target,
	type,
}: {
	onAction: (action: Action, confirmed: OrderConfirmations) => void;
	pending: boolean;
	status: OrderStatus;
	target: OrderTarget;
	type: OrderType;
}) {
	const refundsGems = type === "Withdraw Gems";
	return (
		<div className="flex gap-1">
			<OrderActionButton
				action="deliver"
				disabled={pending}
				icon={<CheckIcon />}
				onConfirm={(confirmed) => onAction("deliver", confirmed)}
				target={target}
				title="Mark delivered"
			/>
			<OrderActionButton
				action="fail"
				disabled={pending || status !== "pending"}
				icon={<XIcon />}
				onConfirm={(confirmed) => onAction("fail", confirmed)}
				target={target}
				title="Mark failed (no refund)"
			/>
			<OrderActionButton
				action="refund"
				disabled={pending}
				icon={<Undo2Icon />}
				onConfirm={(confirmed) => onAction("refund", confirmed)}
				target={target}
				title={
					refundsGems
						? "Failed + refund gems"
						: "Mark refunded (no gems to return)"
				}
			/>
		</div>
	);
}
