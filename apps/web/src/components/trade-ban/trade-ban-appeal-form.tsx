"use client";

import {
	TRADE_BAN_LIMITS,
	type TradeBanAppealInput,
	type TradeBanDoneResponse,
} from "@hype/contracts/trade-bans";
import { Button } from "@hype/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { toastError } from "@/components/commerce/use-api-error";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

const MESSAGE = "trade-ban-appeal";

/** Appeal the trade ban: one text, once per ban. */
export function TradeBanAppealForm() {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	const [message, setMessage] = useState("");
	const form = useFormErrors();
	const send = useMutation({
		mutationFn: (body: TradeBanAppealInput) =>
			api.post<TradeBanDoneResponse>("/api/me/trade-ban/appeal", body, {
				idempotencyKey: attempt.keyFor(body),
			}),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
		},
		onSuccess: () => {
			attempt.reset();
			toast.success("Appeal sent.");
			queryClient.invalidateQueries({ queryKey: ["me", "trade-ban"] });
		},
	});
	return (
		<form
			className="grid gap-4"
			noValidate
			onSubmit={form.onSubmit(
				() => send.mutate({ message: message.trim() }),
				() => ({
					[MESSAGE]:
						message.trim().length >= TRADE_BAN_LIMITS.minMessage
							? null
							: `Write at least ${TRADE_BAN_LIMITS.minMessage} characters.`,
				})
			)}
		>
			<Field>
				<FieldLabel htmlFor={MESSAGE}>Appeal this trade ban</FieldLabel>
				<Textarea
					id={MESSAGE}
					maxLength={TRADE_BAN_LIMITS.maxMessage}
					onChange={(e) => {
						setMessage(e.target.value);
						form.clear(MESSAGE);
					}}
					rows={5}
					value={message}
					{...form.invalid(MESSAGE)}
				/>
				{form.error(MESSAGE) ?? (
					<FieldDescription>
						Say what happened and why the ban should end. You can appeal once.
					</FieldDescription>
				)}
			</Field>
			<Button
				busy={send.isPending}
				className="justify-self-start"
				// Sent once per ban: it stays shut while the page loads again.
				disabled={send.isSuccess}
				type="submit"
			>
				{send.isPending ? "Sending…" : "Send appeal"}
			</Button>
		</form>
	);
}
