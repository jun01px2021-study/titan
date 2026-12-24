"use client";

import {
	ART_FINISH_XP,
	type Artwork,
	finishedName,
} from "@hype/contracts/art-pieces";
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

import { QualityDot } from "@/components/items/item-image";

/** The last step before a finish: what it takes and what it gives. */
export function FinishDialog({
	artwork,
	first,
	onConfirm,
	onOpenChange,
	open,
}: {
	artwork: Artwork;
	/** The player never finished this one: it pays XP. */
	first: boolean;
	onConfirm: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	return (
		<AlertDialog onOpenChange={onOpenChange} open={open}>
			<AlertDialogContent className="sm:max-w-md!">
				<AlertDialogHeader>
					<AlertDialogTitle>Finish {artwork.name}?</AlertDialogTitle>
					<AlertDialogDescription>
						This uses up one of each of its nine pieces and cannot be undone.
						Your spare copies stay.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<dl className="space-y-1.5 rounded-lg bg-tint p-3 text-sm">
					<div className="flex justify-between gap-4">
						<dt className="text-muted-foreground">You get</dt>
						<dd className="text-right font-medium">
							<QualityDot className="mr-1.5" quality="Iconic" />
							Iconic {finishedName(artwork)}
						</dd>
					</div>
					<div className="flex justify-between gap-4">
						<dt className="text-muted-foreground">XP</dt>
						<dd className="text-right font-medium tabular-nums">
							{first
								? `${ART_FINISH_XP.toLocaleString("en-US")} XP`
								: "None, only the first time pays"}
						</dd>
					</div>
				</dl>
				<AlertDialogFooter>
					<AlertDialogCancel>Keep my pieces</AlertDialogCancel>
					<AlertDialogAction
						onClick={() => {
							onOpenChange(false);
							onConfirm();
						}}
					>
						Finish the artwork
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
