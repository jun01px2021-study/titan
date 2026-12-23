"use client";

import { CodeIcon, FlagIcon, LinkIcon, Trash2Icon } from "lucide-react";
import { type ComponentProps, type ReactElement, useState } from "react";
import { ActionMenu, type MenuAction } from "@/components/core/action-menu";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { ReportContentDialog } from "@/components/support/report-content-dialog";
import { toast } from "@/lib/toast";
import type { ThreadDetail } from "./types";
import type { ThreadActions } from "./use-thread-actions";

const when = (ok: boolean, action: MenuAction) => (ok ? [action] : []);

/**
 * A thread's "…" menu (a bottom sheet on phones) and the dialogs it opens
 * (#1415). A chunk of its own: thread-view.tsx draws the same button and
 * mounts this, open, on the first press (see core/lazy-menu.tsx).
 */
export function ThreadMenu({
	detail,
	actions,
	source,
	setSource,
	trigger,
}: {
	detail: ThreadDetail;
	actions: ThreadActions;
	source: boolean;
	setSource: (update: (s: boolean) => boolean) => void;
	trigger: ReactElement<ComponentProps<"button">>;
}) {
	const [confirm, setConfirm] = useState(false);
	const [reporting, setReporting] = useState(false);
	const { thread, viewer } = detail;
	const copyLink = () => {
		navigator.clipboard
			.writeText(`${window.location.origin}/forum/thread/${thread.id}`)
			.then(() => toast.success("Link copied."))
			.catch(() => toast.error("Could not copy the link."));
	};
	return (
		<>
			<ActionMenu
				actions={[
					{
						icon: <LinkIcon />,
						id: "copy",
						label: "Copy link",
						onSelect: copyLink,
					},
					{
						icon: <CodeIcon />,
						id: "source",
						label: source ? "Hide source" : "View source",
						onSelect: () => setSource((s) => !s),
					},
					...when(viewer.signedIn && !viewer.isAuthor, {
						icon: <FlagIcon />,
						id: "report",
						label: "Report",
						onSelect: () => setReporting(true),
					}),
					// Staff delete from their own menu, with a reason.
					...when(viewer.canDelete && !viewer.canModerate, {
						destructive: true,
						icon: <Trash2Icon />,
						id: "delete",
						label: "Delete",
						onSelect: () => setConfirm(true),
						section: true,
					}),
				]}
				title="Thread actions"
				trigger={trigger}
			/>
			<ConfirmDialog
				confirmLabel="Delete"
				description="This thread will be removed and will no longer be available for viewing. Are you sure you want to continue?"
				destructive
				hold
				onConfirm={() => actions.remove.mutate()}
				onOpenChange={setConfirm}
				open={confirm}
				title="Delete Thread"
			/>
			<ReportContentDialog
				onOpenChange={setReporting}
				open={reporting}
				targetId={thread.id}
				type="forum_thread"
			/>
		</>
	);
}
