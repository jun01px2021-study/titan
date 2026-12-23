"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, api } from "@/lib/api-client";
import { useAttemptKeys } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import type { AdminKeyOrder, AdminKeyPayment } from "../types";
import { ADMIN_KEY } from "./admin-rules";

const errorToast = (error: unknown) =>
	toast.error(error instanceof ApiError ? error.message : "Request failed");

/**
 * Staff POST: toasts the outcome, runs `reset` and refreshes every tab on
 * success. `mutationFn` gets the attempt's idempotency key: pressing again
 * after a timeout replays the first answer instead of paying out twice.
 */
export function useAdminMutation<TInput>(
	mutationFn: (input: TInput, idempotencyKey: string) => Promise<unknown>,
	success: string,
	reset: () => void
) {
	const queryClient = useQueryClient();
	const attempts = useAttemptKeys();
	return useMutation({
		mutationFn: (input: TInput) =>
			mutationFn(input, attempts.keyFor(success, input)),
		onError: (error) => {
			attempts.settle(success, error);
			errorToast(error);
		},
		onSuccess: () => {
			attempts.done(success);
			toast.success(success);
			reset();
			queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
		},
	});
}

/**
 * Manual fulfil and close of an order. Both dialogs share one note (and the
 * offer id of a fulfil); a success clears them and closes either dialog.
 */
export function useOrderActions() {
	const [fulfilFor, setFulfilFor] = useState<AdminKeyOrder | null>(null);
	const [failFor, setFailFor] = useState<AdminKeyOrder | null>(null);
	const [note, setNote] = useState("");
	const [offerId, setOfferId] = useState("");
	const reset = () => {
		setFulfilFor(null);
		setFailFor(null);
		setNote("");
		setOfferId("");
	};

	const fulfil = useAdminMutation(
		(
			input: { id: string; note: string; tradeOfferId: string },
			idempotencyKey
		) =>
			api.post(
				`/api/tradebot/admin/orders/${input.id}/fulfil`,
				{
					note: input.note,
					...(input.tradeOfferId ? { tradeOfferId: input.tradeOfferId } : {}),
				},
				{ idempotencyKey }
			),
		"Order fulfilled and added to the account",
		reset
	);

	const fail = useAdminMutation(
		(input: { id: string; note: string }, idempotencyKey) =>
			api.post(
				`/api/tradebot/admin/orders/${input.id}/fail`,
				{ note: input.note },
				{ idempotencyKey }
			),
		"Order closed",
		reset
	);

	return {
		fail,
		failFor,
		fulfil,
		fulfilFor,
		note,
		offerId,
		setFailFor,
		setFulfilFor,
		setNote,
		setOfferId,
	};
}

/** Flagging a payment as refunded, optionally taking back what it paid. */
export function useRefundAction() {
	const [refundFor, setRefundFor] = useState<AdminKeyPayment | null>(null);
	const [note, setNote] = useState("");
	const [revoke, setRevoke] = useState(true);

	const refund = useAdminMutation(
		(
			input: { id: string; note: string; revokePlus: boolean },
			idempotencyKey
		) =>
			api.post(
				`/api/tradebot/admin/payments/${input.id}/refund`,
				{ note: input.note, revokePlus: input.revokePlus },
				{ idempotencyKey }
			),
		"Payment flagged",
		() => {
			setRefundFor(null);
			setNote("");
		}
	);

	return { note, refund, refundFor, revoke, setNote, setRefundFor, setRevoke };
}
