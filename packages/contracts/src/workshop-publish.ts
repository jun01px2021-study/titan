// Publishing of an accepted Workshop item (#679): the steps the
// `workshop-publish` job runs after the accept, and what the item's page
// shows of them. No zod and no database: the web app reads it too.
import type { WorkshopCurrency } from "./workshop-destinations";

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
 * pending: its turn has not come yet; running: the job works on it now;
 * waiting: something outside the job is missing (`message` says what), tried
 * again by itself; skipped: this item does not need the step.
 */
export const WORKSHOP_PUBLISH_STATES = [
	"pending",
	"running",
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
	running: "Running",
	skipped: "Not needed",
	waiting: "Waiting",
};

/** Sent as fields, not in the message, so the site can draw the icon (#1114). */
export interface WorkshopPublishPrice {
	/** credits: cents; gems: whole gems. */
	amount: number;
	currency: WorkshopCurrency;
}

export interface WorkshopPublishStepView {
	/** When the step was last run. */
	at: string | null;
	id: WorkshopPublishStepId;
	/** What was done, is missing or went wrong. */
	message: string;
	/** What the item is for sale at ("For sale" is the message); else null. */
	price: WorkshopPublishPrice | null;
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
