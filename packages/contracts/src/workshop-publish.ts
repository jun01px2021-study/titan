// Publishing of an accepted Workshop item (#679): the steps the
// `workshop-publish` job runs after the accept, and what the item's page
// shows of them. No zod and no database: the web app reads it too.

/** In the order the job runs them. */
export const WORKSHOP_PUBLISH_STEPS = [
	"check",
	"fastdl",
	"servers",
	"launcher",
	"shop",
] as const;
export type WorkshopPublishStepId = (typeof WORKSHOP_PUBLISH_STEPS)[number];

/**
 * pending: its turn has not come yet; waiting: something outside the job is
 * missing (`message` says what), tried again by itself; skipped: this item
 * does not need the step.
 */
export const WORKSHOP_PUBLISH_STATES = [
	"pending",
	"waiting",
	"done",
	"failed",
	"skipped",
] as const;
export type WorkshopPublishState = (typeof WORKSHOP_PUBLISH_STATES)[number];

export const WORKSHOP_PUBLISH_STEP_LABEL: Record<
	WorkshopPublishStepId,
	string
> = {
	check: "File check",
	fastdl: "FastDL",
	launcher: "Launcher download",
	servers: "Game servers",
	shop: "Shop",
};

export const WORKSHOP_PUBLISH_STATE_LABEL: Record<
	WorkshopPublishState,
	string
> = {
	done: "Done",
	failed: "Failed",
	pending: "Not started",
	skipped: "Not needed",
	waiting: "Waiting",
};

export interface WorkshopPublishStepView {
	/** When the step was last run. */
	at: string | null;
	id: WorkshopPublishStepId;
	/** What was done, is missing or went wrong. */
	message: string;
	state: WorkshopPublishState;
}

/** `GET /api/workshop/submissions/:id/publish` (moderators). */
export interface WorkshopPublishView {
	/** A step failed or waits: it can be run again now. */
	canRetry: boolean;
	/** False before the accept, and for items accepted without this job. */
	exists: boolean;
	/** The submission was closed or deleted: the steps undo the publishing. */
	removing: boolean;
	/** The job still has work to do. */
	running: boolean;
	steps: WorkshopPublishStepView[];
}
