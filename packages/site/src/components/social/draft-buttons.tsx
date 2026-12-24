"use client";

import { hasDraftContent } from "@hype/contracts/social-limits";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import {
	type MouseEvent,
	type ReactNode,
	useState,
	useSyncExternalStore,
} from "react";

import type { DraftSession } from "@/lib/post-draft-session";
import { shelveDraft } from "./draft-toasts";
import { useDraftWords } from "./use-box-draft";

/** A press on a button leaves the caret, and so the tools, where they are. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/** Whether there is anything in the draft, a picture on its way included. */
export function useHasDraft(session: DraftSession): boolean {
	const { text, thread } = useDraftWords(session);
	const { get, subscribe } = session.pictures;
	const pictures = useSyncExternalStore(subscribe, get, get);
	return pictures.length > 0 || hasDraftContent({ pictures: [], text, thread });
}

/**
 * "Save draft" and "Drafts" in the box of a post or a forum thread (#240).
 * The box keeps its text by itself; "Save draft" puts it in the list and
 * empties the box. `children` are more buttons of that row.
 */
export function DraftButtons({
	children,
	className,
	locked,
	onList,
	session,
}: {
	children?: ReactNode;
	className?: string;
	/** It is being sent. */
	locked: boolean;
	onList: () => void;
	session: DraftSession;
}) {
	const [saving, setSaving] = useState(false);
	const hasDraft = useHasDraft(session);
	const save = async () => {
		setSaving(true);
		await shelveDraft(session);
		setSaving(false);
	};
	return (
		<div className={cn("flex items-center gap-1", className)}>
			<Button
				busy={saving}
				disabled={locked || !hasDraft}
				onClick={save}
				onMouseDown={keepFocus}
				size="sm"
				type="button"
				variant="ghost"
			>
				Save draft
			</Button>
			<Button
				disabled={locked || saving}
				onClick={onList}
				onMouseDown={keepFocus}
				size="sm"
				type="button"
				variant="ghost"
			>
				Drafts
			</Button>
			{children}
		</div>
	);
}
