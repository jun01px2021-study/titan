import type { DraftSession } from "@/lib/post-draft-session";
import { toast } from "@/lib/toast";
import { errorToast } from "./feedback";
import { liveDrafts } from "./live-drafts";

type DraftState = ReturnType<DraftSession["state"]>;

/** Tells the writer what became of the draft they put away. */
function tell(
	session: DraftSession,
	saved: boolean,
	{ changed, empty, failedPicture, uploading }: DraftState,
	where: string
) {
	if (!saved) {
		errorToast(session.problem(), `Couldn't save your draft. ${where}`);
	} else if (uploading) {
		toast.info("Your pictures are still uploading. The draft keeps them too.");
	} else if (failedPicture) {
		toast.error(
			"A picture didn't upload, so your draft is without it. Open the draft again to retry."
		);
	} else if (changed && !empty) {
		toast.success("Saved to Drafts");
	}
}

/** The window closed: what is in it is saved, and the writer is told. */
export async function keepDraft(session: DraftSession): Promise<void> {
	if (session.taken()) {
		return;
	}
	const state = session.state();
	tell(
		session,
		await session.save(),
		state,
		"Open the window again to keep it."
	);
}

/** "Save draft" in a box of a page: into the list, and the box is empty. */
export async function shelveDraft(session: DraftSession): Promise<void> {
	const state = { ...session.state(), changed: true };
	tell(
		session,
		await liveDrafts.shelve(session),
		state,
		"It is still in the box."
	);
}
