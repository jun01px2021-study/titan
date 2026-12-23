"use client";

// The question before a copy goes in the collection book: it is used up for
// good, so nothing happens without a clear yes (#1619).
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@hype/ui/components/alert-dialog";
import { useMutation } from "@tanstack/react-query";

import { withCurrency } from "@/components/core/currency-amount";
import {
	toastError,
	useInvalidateInventory,
} from "@/components/inventory/hooks";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { toast } from "@/lib/toast";

import type { BookCopy } from "./add-to-book";

export function AddToBookDialog({
	copy,
	onClose,
	onDone,
}: {
	copy: BookCopy;
	onClose: () => void;
	/** After the copy went in the book. */
	onDone?: () => void;
}) {
	const invalidate = useInvalidateInventory();
	const add = useMutation({
		mutationFn: () =>
			api.post<{ reward: number }>(`/api/inventory/items/${copy.id}/slot`),
		onError: toastError,
		onSuccess: ({ reward }) => {
			toast.success(
				`${copy.name} is in your collection book${
					reward ? ` (+${formatNumber(reward)} XP)` : ""
				}.`
			);
			onClose();
			onDone?.();
			invalidate();
		},
	});
	return (
		<AlertDialog
			onOpenChange={(open) => (open || add.isPending ? null : onClose())}
			open
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Add to your collection book?</AlertDialogTitle>
					<AlertDialogDescription>
						This uses up your {copy.name} for good: the copy leaves your
						inventory and never comes back. It fills its place in the book
						{copy.xp > 0
							? withCurrency(
									` and gives you at least ${formatNumber(copy.xp)} XP`
								)
							: null}
						.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={add.isPending}>Cancel</AlertDialogCancel>
					<AlertDialogAction
						disabled={add.isPending}
						onClick={() => add.mutate()}
						variant="destructive"
					>
						Use it up and add
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
