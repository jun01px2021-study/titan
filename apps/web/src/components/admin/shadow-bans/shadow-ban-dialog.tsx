"use client";

import {
	SHADOW_BAN_LIMITS,
	type ShadowBanGivenResponse,
	type ShadowBanInput,
} from "@hype/contracts/shadow-bans";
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
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { toastError } from "@/components/commerce/use-api-error";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

const REASON = "shadow-ban-reason";
const DAYS = "shadow-ban-days";
const DEFAULT_DAYS = 3;
const WHOLE = /^\d{1,3}$/;

/** Give a shadow ban (mod+): reason and days, at most `maxDays`. */
export function ShadowBanDialog({
	maxDays,
	name,
	onDone,
	userId,
}: {
	maxDays: number;
	name: string;
	onDone: () => void;
	userId: string;
}) {
	const attempt = useAttemptKey();
	const firstDays = String(Math.min(DEFAULT_DAYS, maxDays));
	const [open, setOpen] = useState(false);
	const [reason, setReason] = useState("");
	const [length, setLength] = useState(firstDays);
	const form = useFormErrors();
	const days = WHOLE.test(length.trim()) ? Number(length.trim()) : 0;
	const daysFit = days >= 1 && days <= maxDays;
	const give = useMutation({
		mutationFn: (body: ShadowBanInput) =>
			api.post<ShadowBanGivenResponse>(
				`/api/admin/users/${userId}/shadow-bans`,
				body,
				{ idempotencyKey: attempt.keyFor(body) }
			),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
		},
		onSuccess: () => {
			attempt.reset();
			toast.success(`${name} has a shadow ban.`);
			setReason("");
			setLength(firstDays);
			setOpen(false);
			onDone();
		},
	});
	const submit = () => give.mutate({ days, reason: reason.trim() });
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogTrigger render={<Button size="sm" variant="outline" />}>
				Give a shadow ban
			</DialogTrigger>
			<DialogContent className="sm:max-w-lg">
				<form
					className="grid gap-4"
					noValidate
					onSubmit={form.onSubmit(submit, () => ({
						[DAYS]: daysFit ? null : `Enter 1 to ${maxDays} days.`,
						[REASON]:
							reason.trim().length >= SHADOW_BAN_LIMITS.minReason
								? null
								: "Give a reason.",
					}))}
				>
					<DialogHeader>
						<DialogTitle>Give {name} a shadow ban?</DialogTitle>
						<DialogDescription>
							They keep playing and aren't told. On our servers they deal no
							damage to players, half damage to MvM robots, and take double
							damage.
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={REASON}>Reason</FieldLabel>
						<Textarea
							id={REASON}
							maxLength={SHADOW_BAN_LIMITS.maxReason}
							onChange={(e) => {
								setReason(e.target.value);
								form.clear(REASON);
							}}
							rows={3}
							value={reason}
							{...form.invalid(REASON)}
						/>
						{form.error(REASON) ?? (
							<FieldDescription>Only staff read this.</FieldDescription>
						)}
					</Field>
					<Field>
						<FieldLabel htmlFor={DAYS}>Days</FieldLabel>
						<Input
							id={DAYS}
							inputMode="numeric"
							onChange={(e) => {
								setLength(e.target.value);
								form.clear(DAYS);
							}}
							value={length}
							{...form.invalid(DAYS)}
						/>
						{form.error(DAYS) ?? (
							<FieldDescription>
								{maxDays} at most. Give a normal ban for longer.
							</FieldDescription>
						)}
					</Field>
					<DialogFooter>
						<Button
							onClick={() => setOpen(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button busy={give.isPending} type="submit" variant="destructive">
							{give.isPending ? "Giving…" : "Give shadow ban"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
