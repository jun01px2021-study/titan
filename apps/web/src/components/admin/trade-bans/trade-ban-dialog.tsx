"use client";

import {
	TRADE_BAN_LIMITS,
	type TradeBanGivenResponse,
	type TradeBanInput,
} from "@hype/contracts/trade-bans";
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
import { useId, useState } from "react";

import { SimpleSelect } from "@/components/admin/simple-select";
import { toastError } from "@/components/commerce/use-api-error";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import {
	TRADE_BAN_LENGTHS,
	type TradeBanLength,
	tradeBanDays,
} from "./trade-ban-format";

const REASON = "trade-ban-reason";
const DAYS = "trade-ban-days";

/** Give a trade ban (mod+): reason and length. */
export function TradeBanDialog({
	name,
	onDone,
	userId,
}: {
	name: string;
	onDone: () => void;
	userId: string;
}) {
	const id = useId();
	const attempt = useAttemptKey();
	const [open, setOpen] = useState(false);
	const [reason, setReason] = useState("");
	const [length, setLength] = useState<TradeBanLength>("7");
	const [custom, setCustom] = useState("");
	const form = useFormErrors();
	const days = tradeBanDays(length, custom);
	const give = useMutation({
		mutationFn: (body: TradeBanInput) =>
			api.post<TradeBanGivenResponse>(
				`/api/admin/users/${userId}/trade-bans`,
				body,
				{ idempotencyKey: attempt.keyFor(body) }
			),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
		},
		onSuccess: () => {
			attempt.reset();
			toast.success(`${name} has a trade ban.`);
			setReason("");
			setCustom("");
			setLength("7");
			setOpen(false);
			onDone();
		},
	});
	const submit = () => {
		if (days !== undefined) {
			give.mutate({ days, reason: reason.trim() });
		}
	};
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogTrigger render={<Button size="sm" variant="outline" />}>
				Give a trade ban
			</DialogTrigger>
			<DialogContent className="sm:max-w-lg">
				<form
					className="grid gap-4"
					noValidate
					onSubmit={form.onSubmit(submit, () => ({
						[DAYS]:
							days === undefined
								? `Enter 1 to ${TRADE_BAN_LIMITS.maxDays} days.`
								: null,
						[REASON]:
							reason.trim().length >= TRADE_BAN_LIMITS.minReason
								? null
								: "Give a reason.",
					}))}
				>
					<DialogHeader>
						<DialogTitle>Give {name} a trade ban?</DialogTitle>
						<DialogDescription>
							They can still play and chat. They can't trade, sell, buy from
							players, gift, join giveaways or post on the Trade Outpost. Open
							trade offers are cancelled and the items go back.
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={REASON}>Reason</FieldLabel>
						<Textarea
							id={REASON}
							maxLength={TRADE_BAN_LIMITS.maxReason}
							onChange={(e) => {
								setReason(e.target.value);
								form.clear(REASON);
							}}
							rows={3}
							value={reason}
							{...form.invalid(REASON)}
						/>
						{form.error(REASON) ?? (
							<FieldDescription>The player reads this.</FieldDescription>
						)}
					</Field>
					<Field>
						<FieldLabel htmlFor={`${id}-length`}>Length</FieldLabel>
						<SimpleSelect
							id={`${id}-length`}
							onChange={(next) => {
								setLength(next);
								form.clear(DAYS);
							}}
							options={TRADE_BAN_LENGTHS}
							value={length}
						/>
					</Field>
					{length === "custom" ? (
						<Field>
							<FieldLabel htmlFor={DAYS}>Days</FieldLabel>
							<Input
								id={DAYS}
								inputMode="numeric"
								onChange={(e) => {
									setCustom(e.target.value);
									form.clear(DAYS);
								}}
								value={custom}
								{...form.invalid(DAYS)}
							/>
							{form.error(DAYS)}
						</Field>
					) : null}
					<DialogFooter>
						<Button
							onClick={() => setOpen(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button busy={give.isPending} type="submit" variant="destructive">
							{give.isPending ? "Giving…" : "Give trade ban"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
