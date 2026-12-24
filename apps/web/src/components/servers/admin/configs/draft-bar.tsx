"use client";

import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { RotateCcwIcon, SaveIcon } from "lucide-react";

import { useUnsavedGuard } from "@/components/admin/items/use-unsaved-guard";
import { ConfirmDialog } from "@/components/core/confirm-button";

/** What the bar needs of an edit: useConfigDraft or useTemplateDraft. */
export interface DraftEdit<Field extends string> {
	changed: readonly Field[];
	dirty: boolean;
	discard: () => void;
	/** Somebody else saved in between. */
	outdated: boolean;
	problem: string | null;
	save: { isPending: boolean; mutate: () => void };
}

/** Above the tab bar on a phone: what is not saved yet, Discard and Save. */
function SaveBar<Field extends string>({
	edit,
	fieldNames,
	noun,
}: {
	edit: DraftEdit<Field>;
	fieldNames: Record<Field, string>;
	noun: string;
}) {
	const busy = edit.save.isPending;
	const names = edit.changed.map((field) => fieldNames[field]).join(", ");
	const problem = edit.outdated
		? `Somebody else saved this ${noun}. Discard your changes to load the new version, then make them again.`
		: edit.problem;
	return (
		<div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 pb-3 md:bottom-0">
			<div className="flex flex-col gap-3 rounded-xl bg-popover/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
				<p
					aria-live="polite"
					className={
						problem
							? "min-w-0 text-sm text-warning"
							: "min-w-0 text-muted-foreground text-sm"
					}
					role="status"
				>
					{problem ?? `Not saved yet: ${names}.`}
				</p>
				<div className="flex shrink-0 gap-2">
					<Button busy={busy} onClick={edit.discard} variant="outline">
						<RotateCcwIcon />
						Discard
					</Button>
					<Button
						busy={busy}
						className="flex-1 sm:flex-none"
						disabled={problem !== null}
						onClick={() => edit.save.mutate()}
					>
						{busy ? <Spinner /> : <SaveIcon />}
						Save changes
					</Button>
				</div>
			</div>
		</div>
	);
}

/**
 * The end of every editor page: the save bar while something is not saved,
 * and the question before a link (another tab too) drops it.
 */
export function DraftBar<Field extends string>({
	canEdit,
	edit,
	fieldNames,
	noun,
}: {
	canEdit: boolean;
	edit: DraftEdit<Field>;
	fieldNames: Record<Field, string>;
	/** What is edited, in words: "template", "game mode". */
	noun: string;
}) {
	const guard = useUnsavedGuard(edit.dirty);
	return (
		<>
			{canEdit && edit.dirty ? (
				<SaveBar edit={edit} fieldNames={fieldNames} noun={noun} />
			) : null}
			<ConfirmDialog
				confirmLabel="Leave without saving"
				description="Your changes on this page are not saved and are lost."
				destructive
				onConfirm={guard.leave}
				onOpenChange={(open) => (open ? undefined : guard.stay())}
				open={guard.pending !== null}
				title="Leave without saving?"
			/>
		</>
	);
}
