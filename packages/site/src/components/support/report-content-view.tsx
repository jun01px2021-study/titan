"use client";

import type { ContentReportType } from "@hype/contracts/support";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Textarea } from "@hype/ui/components/textarea";
import { type RefObject, useState } from "react";

import { api } from "@/lib/api-client";

import { REPORT_LABEL, REPORT_REASON_MAX } from "./report-content";
import { useSubmit } from "./use-submit";

const REPORT_REASON_MIN = 3;

/**
 * The report dialog itself, a chunk of its own: report-content-dialog.tsx
 * loads it the first time a report opens.
 */
export function ReportContentView({
	finalFocus,
	onReported,
	open,
	setOpen,
	targetId,
	type,
}: {
	/** Where focus goes on close (the trigger); the focused element if unset. */
	finalFocus?: RefObject<HTMLElement | null>;
	/** After the report is filed; a reported comment hides for its reporter. */
	onReported?: () => void;
	open: boolean;
	setOpen: (open: boolean) => void;
	targetId: string;
	type: ContentReportType;
}) {
	const [reason, setReason] = useState("");
	const submit = useSubmit(
		() =>
			api.post("/api/support/reports", {
				reason: reason.trim(),
				targetId,
				type,
			}),
		{
			onSuccess: () => {
				setOpen(false);
				setReason("");
				onReported?.();
			},
			success: onReported
				? "Thanks. It's hidden for you while staff review it."
				: "Thanks. Staff will review your report.",
		}
	);
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogContent finalFocus={finalFocus}>
				<DialogHeader>
					<DialogTitle>Report this {REPORT_LABEL[type]}</DialogTitle>
					<DialogDescription>
						Tell the moderators what is wrong. A support ticket is opened for
						you.
					</DialogDescription>
				</DialogHeader>
				<Textarea
					aria-label="Reason"
					maxLength={REPORT_REASON_MAX}
					onChange={(e) => setReason(e.target.value)}
					placeholder="Reason"
					rows={4}
					value={reason}
				/>
				<DialogFooter>
					<DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
					<Button
						busy={submit.isPending}
						disabled={reason.trim().length < REPORT_REASON_MIN}
						onClick={() => submit.mutate(undefined)}
					>
						Submit report
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
