"use client";

import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { CheckIcon } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";

import { dropWords } from "./hub-words";
import { ReportQuestDialog } from "./report-quest-dialog";
import type { HubActions, HubContract } from "./types";

/** Give a contract up: the dialog says what it costs before it happens. */
export function DropAction({
	contract,
	title,
	credits,
	onDrop,
}: {
	contract: HubContract;
	title: string;
	credits: number;
	onDrop: HubActions["onDrop"];
}) {
	const [open, setOpen] = useState(false);
	const words = dropWords(contract, credits);
	return (
		<>
			<Button
				className="w-full border-destructive text-destructive"
				onClick={() => setOpen(true)}
				variant="outline"
			>
				Giving up?
			</Button>
			{words.canPay ? (
				<ConfirmDialog
					confirmLabel="Drop contract"
					description={words.description}
					destructive
					hold
					onConfirm={() => onDrop(contract.id)}
					onOpenChange={setOpen}
					open={open}
					title={`Drop ${title}?`}
				/>
			) : (
				<Dialog onOpenChange={setOpen} open={open}>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>Not enough credits to drop {title}</DialogTitle>
							<DialogDescription>
								Dropping costs{" "}
								<CurrencyAmount
									amount={contract.dropFeeCents ?? 0}
									currency="credits"
								/>{" "}
								and you have{" "}
								<CurrencyAmount amount={credits} currency="credits" />. The fee
								gets smaller as the timer runs down. You can also finish the
								contract: it pays out when you claim it.
							</DialogDescription>
						</DialogHeader>
						<DialogFooter>
							<Button onClick={() => setOpen(false)} variant="outline">
								Close
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			)}
		</>
	);
}

/** Says that a running daily contract looks broken. */
export function ReportAction({
	contract,
	title,
	onReport,
}: {
	contract: HubContract;
	title: string;
	onReport: HubActions["onReport"];
}) {
	const [open, setOpen] = useState(false);
	if (contract.reportedByMe) {
		return (
			<span className="inline-flex h-7 items-center gap-1 px-2.5 text-muted-foreground text-xs">
				<CheckIcon aria-hidden="true" className="size-3.5" /> You reported this
			</span>
		);
	}
	return (
		<>
			<Button
				className="text-muted-foreground"
				onClick={() => setOpen(true)}
				size="sm"
				variant="ghost"
			>
				Report a problem
			</Button>
			<ReportQuestDialog
				contract={contract}
				onOpenChange={setOpen}
				onReport={onReport}
				open={open}
				title={title}
			/>
		</>
	);
}
