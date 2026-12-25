"use client";

import { hasRole } from "@hype/auth/role-rank";
import { SAFE_BONUS_MAX, type SafeInfo } from "@hype/contracts/casino";
import type {
	SafeBonusInput,
	SafeBonusResult,
} from "@hype/contracts/safe-bonus";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@hype/ui/components/dialog";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { typedNumber } from "@/components/admin/community-goal/goal-model";
import { toastError } from "@/components/commerce/use-api-error";
import { MIN_REASON_LENGTH } from "@/components/core/reason-dialog";
import { useFormErrors } from "@/hooks/use-form-errors";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { SAFE_KEY } from "@/lib/live/query-keys";
import { roleOf } from "@/lib/staff-role";
import { toast } from "@/lib/toast";

import { ordinal } from "./format";

const AMOUNT = "safe-bonus-amount";
const REASON = "safe-bonus-reason";
const RANGE = { max: SAFE_BONUS_MAX / 100, min: 0, whole: true };

function BonusForm({
	onClose,
	safe,
}: {
	onClose: () => void;
	safe: SafeInfo;
}) {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	const form = useFormErrors();
	// The page moves on to the next safe by itself; this form stays on the safe
	// it was opened for.
	const [target] = useState(safe);
	const [amount, setAmount] = useState(
		target.bonus > 0 ? String(target.bonus / 100) : ""
	);
	const [reason, setReason] = useState("");
	const dollars = typedNumber(amount, RANGE);
	const save = useMutation({
		mutationFn: (body: SafeBonusInput) =>
			api.post<SafeBonusResult>("/api/casino/admin/safe/bonus", body, {
				idempotencyKey: attempt.keyFor(body),
			}),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
			queryClient.invalidateQueries({ queryKey: SAFE_KEY });
		},
		onSuccess: (res) => {
			attempt.reset();
			toast.success(
				res.bonus > 0
					? `The ${ordinal(res.safeNumber)} safe now has the bonus.`
					: `The ${ordinal(res.safeNumber)} safe has no bonus now.`
			);
			queryClient.invalidateQueries({ queryKey: SAFE_KEY });
			onClose();
		},
	});
	const submit = () =>
		save.mutate({
			bonus: (dollars ?? 0) * 100,
			reason: reason.trim(),
			safeId: target.id,
		});
	return (
		<form
			className="space-y-4"
			noValidate
			onSubmit={form.onSubmit(submit, () => ({
				[AMOUNT]:
					typeof dollars === "number"
						? null
						: `Enter whole dollars from 0 to ${RANGE.max.toLocaleString("en-US")}.`,
				[REASON]:
					reason.trim().length >= MIN_REASON_LENGTH
						? null
						: "Give a reason for the audit log.",
			}))}
		>
			<DialogHeader>
				<DialogTitle>Bonus on the {ordinal(target.number)} safe</DialogTitle>
				<DialogDescription>
					Whoever cracks this safe gets the bonus together with the prize. If
					the safe explodes, the bonus is gone. Every server says it in chat.
				</DialogDescription>
			</DialogHeader>
			<Field>
				<FieldLabel htmlFor={AMOUNT}>Bonus in credits ($)</FieldLabel>
				<Input
					autoComplete="off"
					id={AMOUNT}
					inputMode="numeric"
					onChange={(e) => {
						setAmount(e.target.value);
						form.clear(AMOUNT);
					}}
					placeholder="5,000"
					value={amount}
					{...form.invalid(AMOUNT)}
				/>
				{form.error(AMOUNT) ?? (
					<FieldDescription>
						Whole dollars, at most {RANGE.max.toLocaleString("en-US")}. This
						replaces the bonus the safe has now; 0 takes it off.
					</FieldDescription>
				)}
			</Field>
			<Field>
				<FieldLabel htmlFor={REASON}>Reason</FieldLabel>
				<Textarea
					id={REASON}
					maxLength={500}
					onChange={(e) => {
						setReason(e.target.value);
						form.clear(REASON);
					}}
					rows={2}
					value={reason}
					{...form.invalid(REASON)}
				/>
				{form.error(REASON) ?? (
					<FieldDescription>Only staff see it, in the log.</FieldDescription>
				)}
			</Field>
			<DialogFooter>
				<Button onClick={onClose} type="button" variant="outline">
					Cancel
				</Button>
				<Button busy={save.isPending} type="submit">
					{save.isPending ? "Saving…" : "Save bonus"}
				</Button>
			</DialogFooter>
		</form>
	);
}

/** Admins put a one-off bonus on the safe they have on screen (#382). */
export function SafeBonusButton({ safe }: { safe: SafeInfo }) {
	const { data: me } = useMe();
	const [open, setOpen] = useState(false);
	if (!hasRole(roleOf(me), "admin")) {
		return null;
	}
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogTrigger render={<Button size="sm" variant="outline" />}>
				{safe.bonus > 0 ? "Change bonus" : "Set bonus"}
			</DialogTrigger>
			<DialogContent>
				<BonusForm onClose={() => setOpen(false)} safe={safe} />
			</DialogContent>
		</Dialog>
	);
}
