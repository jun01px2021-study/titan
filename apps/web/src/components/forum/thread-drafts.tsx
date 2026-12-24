"use client";

import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { type ReactNode, useState } from "react";

import { DraftButtons } from "@/components/social/draft-buttons";
import { liveDrafts } from "@/components/social/live-drafts";
import { PostDraftsList } from "@/components/social/post-drafts-list";
import { useMe } from "@/hooks/use-me";
import type { DraftSession } from "@/lib/post-draft-session";

/**
 * "Save draft" and "Drafts" of the New Thread form (#240). A thread from the
 * list goes on in the form; what was in it is put in the list. `children` are
 * more buttons of that row.
 */
export function ThreadDrafts({
	box,
	children,
	locked,
	session,
}: {
	box: string;
	children?: ReactNode;
	locked: boolean;
	session: DraftSession;
}) {
	const userId = useMe().data?.user.id;
	const [listed, setListed] = useState(false);
	if (!userId) {
		return null;
	}
	return (
		<>
			<DraftButtons
				className="mr-auto -ml-2"
				locked={locked}
				onList={() => setListed(true)}
				session={session}
			>
				{children}
			</DraftButtons>
			<Dialog onOpenChange={setListed} open={listed}>
				<DialogContent className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]">
					<DialogHeader className="z-10 px-5 pb-1 md:pt-4">
						<DialogTitle>Drafts</DialogTitle>
					</DialogHeader>
					<PostDraftsList
						kind="thread"
						onOpen={(draft) => {
							setListed(false);
							liveDrafts.openInBox(userId, box, draft);
						}}
						userId={userId}
					/>
				</DialogContent>
			</Dialog>
		</>
	);
}
