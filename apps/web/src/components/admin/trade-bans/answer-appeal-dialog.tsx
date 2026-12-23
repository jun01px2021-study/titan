"use client";

import {
	TRADE_BAN_LIMITS,
	type TradeBanAnswer,
	type TradeBanDoneResponse,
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
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";

import { toastError } from "@/components/commerce/use-api-error";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

/** Accept (lifts the ban) or decline an appeal, with the text the player reads. */
export function AnswerAppealDialog({
	accept,
	banId,
	onDone,
}: {
	accept: boolean;
	banId: string;
	onDone: () => void;
}) {
	const fieldId = `answer-${useId()}`;
	const attempt = useAttemptKey();
	const [open, setOpen] = useState(false);
	const [answer, setAnswer] = useState("");
	const form = useFormErrors();
	const send = useMutation({
		mutationFn: (body: TradeBanAnswer) =>
			api.post<TradeBanDoneResponse>(
				`/api/admin/trade-bans/${banId}/appeal`,
				body,
				{ idempotencyKey: attempt.keyFor(body) }
			),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
		},
		onSuccess: () => {
			attempt.reset();
			toast.success(
				accept ? "Appeal accepted, trade ban lifted." : "Appeal declined."
			);
			setAnswer("");
			setOpen(false);
			onDone();
		},
	});
	const action = accept ? "Accept and lift" : "Decline";
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogTrigger
				render={<Button size="sm" variant={accept ? "default" : "outline"} />}
			>
				{accept ? "Accept appeal" : "Decline"}
			</DialogTrigger>
			<DialogContent>
				<form
					className="grid gap-4"
					noValidate
					onSubmit={form.onSubmit(
						() => send.mutate({ accept, answer: answer.trim() }),
						() => ({
							[fieldId]:
								answer.trim().length >= TRADE_BAN_LIMITS.minAnswer
									? null
									: "Write an answer for the player.",
						})
					)}
				>
					<DialogHeader>
						<DialogTitle>
							{accept ? "Accept this appeal?" : "Decline this appeal?"}
						</DialogTitle>
						<DialogDescription>
							{accept
								? "The trade ban ends now and the player can trade again."
								: "The trade ban stays. The player can't appeal it a second time."}
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={fieldId}>Answer to the player</FieldLabel>
						<Textarea
							id={fieldId}
							maxLength={TRADE_BAN_LIMITS.maxAnswer}
							onChange={(e) => {
								setAnswer(e.target.value);
								form.clear(fieldId);
							}}
							rows={3}
							value={answer}
							{...form.invalid(fieldId)}
						/>
						{form.error(fieldId)}
					</Field>
					<DialogFooter>
						<Button
							onClick={() => setOpen(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button
							busy={send.isPending}
							type="submit"
							variant={accept ? "default" : "destructive"}
						>
							{action}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
