"use client";

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@hype/ui/components/alert-dialog";
import { Button } from "@hype/ui/components/button";

import { useSubmit } from "@/components/support/use-submit";
import { api } from "@/lib/api-client";

/** Whose routes a ticket is answered on: its owner's, or those of staff. */
export type TicketMode = "user" | "staff";

export const ticketPath = (mode: TicketMode, number: number) =>
	mode === "staff"
		? `/api/support/admin/tickets/${number}`
		: `/api/support/tickets/${number}`;

/** Closes a ticket without a reply, after a question. */
export function CloseTicketButton({
	className,
	mode,
	name,
	number,
	onClosed,
	variant = "ghost",
}: {
	className?: string;
	mode: TicketMode;
	/** What it is called on the page: a ticket, a report. */
	name: string;
	number: number;
	onClosed: () => void;
	variant?: "ghost" | "outline";
}) {
	const close = useSubmit(() => api.post(`${ticketPath(mode, number)}/close`), {
		onSuccess: onClosed,
		success: `The ${name} has been closed.`,
	});
	return (
		<AlertDialog>
			<AlertDialogTrigger
				render={
					<Button
						busy={close.isPending}
						className={className}
						variant={variant}
					/>
				}
			>
				Close {name}
			</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						Close {name} #{number}?
					</AlertDialogTitle>
					<AlertDialogDescription>
						It can be reopened at any time by adding a reply.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Cancel</AlertDialogCancel>
					<AlertDialogAction onClick={() => close.mutate(undefined)}>
						Close {name}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
