"use client";

import { Button } from "@hype/ui/components/button";
import { FlagIcon } from "lucide-react";

import { ReportContentDialog } from "@/components/support/report-content-dialog";

/** Reports one message of a private conversation to staff. */
export function ReportMessage({ id }: { id: string }) {
	return (
		<ReportContentDialog
			targetId={id}
			trigger={
				<Button
					aria-label="Report this message"
					className="shrink-0 text-muted-foreground opacity-60 hover:opacity-100 focus-visible:opacity-100"
					size="icon-sm"
					title="Report this message to staff"
					variant="ghost"
				/>
			}
			type="private_message"
		>
			<FlagIcon />
		</ReportContentDialog>
	);
}
