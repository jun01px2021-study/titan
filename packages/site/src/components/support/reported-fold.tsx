"use client";

import type { CommentFold } from "@hype/contracts/support";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { EyeOffIcon } from "lucide-react";
import { useState } from "react";
import { TAP_AREA } from "@/lib/tap-area";

const FOLD_TEXT: Record<CommentFold, string> = {
	reported: "You reported this comment.",
	reviewing: "Hidden while moderators review reports about it.",
};

/**
 * A reported comment folds for this viewer (#201): the server sends `fold`
 * for comments they reported or that wait for review after several reports,
 * and a report filed now folds it right away. "Show anyway" opens it.
 */
export function useReportedFold(fold: CommentFold | undefined) {
	const [reportedNow, setReportedNow] = useState(false);
	const [shown, setShown] = useState(false);
	const reason: CommentFold | undefined = reportedNow ? "reported" : fold;
	return {
		/** Shown anyway: offer to hide it again. */
		canHide: reason !== undefined && shown,
		folded: reason !== undefined && !shown,
		hide: () => setShown(false),
		reason,
		reported: () => {
			setReportedNow(true);
			setShown(false);
		},
		show: () => setShown(true),
	};
}

/** The row a folded comment shows instead of its text. */
export function ReportedNotice({
	className,
	onShow,
	reason,
}: {
	className?: string;
	onShow: () => void;
	reason: CommentFold;
}) {
	return (
		<div
			className={cn(
				"flex min-w-0 items-center gap-2 rounded-xl bg-muted/60 px-3 py-1.5 text-muted-foreground text-sm",
				className
			)}
		>
			<EyeOffIcon aria-hidden className="size-4 shrink-0" />
			<span className="min-w-0 flex-1">{FOLD_TEXT[reason]}</span>
			<Button className={TAP_AREA} onClick={onShow} size="xs" variant="ghost">
				Show anyway
			</Button>
		</div>
	);
}

/** On a reported comment shown anyway: fold it again. */
export function HideAgainButton({ onHide }: { onHide: () => void }) {
	return (
		<Button
			aria-label="Hide again"
			onClick={onHide}
			size="icon-xs"
			title="Hide again"
			variant="ghost"
		>
			<EyeOffIcon />
		</Button>
	);
}
