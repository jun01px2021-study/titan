"use client";

import {
	TRADE_RATING,
	TRADE_RATING_VALUES,
	type TradeRatingValue,
} from "@hype/contracts/trade-reputation-limits";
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
import { Label } from "@hype/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@hype/ui/components/radio-group";
import { Textarea } from "@hype/ui/components/textarea";
import { useId, useState } from "react";

import { useMarketAction } from "@/components/market/use-market-action";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";

import { RATING_LABEL } from "./reputation-format";

/** Rate the other side of a finished trade, once (#1695). */
export function RateTradeDialog({
	name,
	offerId,
}: {
	name: string;
	offerId: string;
}) {
	const id = useId();
	const valueId = `${id}-value`;
	const commentId = `${id}-comment`;
	const [open, setOpen] = useState(false);
	const [value, setValue] = useState<TradeRatingValue | null>(null);
	const [comment, setComment] = useState("");
	const form = useFormErrors();
	const rate = useMarketAction(
		(body: { comment: string; value: TradeRatingValue }, attempt) =>
			api.post(`/api/market/trades/${offerId}/rating`, body, attempt),
		{
			onSuccess: () => setOpen(false),
			success: () => `You rated your trade with ${name}.`,
		}
	);
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogTrigger render={<Button size="xs" variant="outline" />}>
				Rate this trade
			</DialogTrigger>
			<DialogContent className="sm:max-w-md">
				<form
					className="grid gap-4"
					noValidate
					onSubmit={form.onSubmit(
						() => {
							if (value) {
								rate.mutate({ comment: comment.trim(), value });
							}
						},
						() => ({ [valueId]: value ? null : "Pick one." })
					)}
				>
					<DialogHeader>
						<DialogTitle>How was your trade with {name}?</DialogTitle>
						<DialogDescription>
							Your rating and comment show on their profile. You can't change
							them later.
						</DialogDescription>
					</DialogHeader>
					<div className="grid gap-2">
						<RadioGroup
							aria-label="Rating"
							className="grid-cols-3"
							id={valueId}
							onValueChange={(next) => {
								setValue(next as TradeRatingValue);
								form.clear(valueId);
							}}
							value={value}
						>
							{TRADE_RATING_VALUES.map((option) => (
								<Label
									className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 text-sm has-data-checked:border-primary has-data-checked:bg-tint"
									key={option}
								>
									<RadioGroupItem value={option} />
									{RATING_LABEL[option]}
								</Label>
							))}
						</RadioGroup>
						{form.error(valueId)}
					</div>
					<Field>
						<FieldLabel htmlFor={commentId}>Comment (optional)</FieldLabel>
						<Textarea
							id={commentId}
							maxLength={TRADE_RATING.maxComment}
							onChange={(e) => setComment(e.target.value)}
							rows={3}
							value={comment}
						/>
						<FieldDescription>
							Up to {TRADE_RATING.maxComment} characters. Everyone can read it.
						</FieldDescription>
					</Field>
					<DialogFooter>
						<Button
							onClick={() => setOpen(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button busy={rate.isPending} type="submit">
							{rate.isPending ? "Sending…" : "Send rating"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
