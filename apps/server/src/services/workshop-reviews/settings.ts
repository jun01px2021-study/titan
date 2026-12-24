// Workshop review settings: the share of staff a side of a vote needs and the
// fewest votes, separate from the ones for bans. Edited by root at
// /admin/workshop-reviews (../admin/staff-vote-settings.ts).
import {
	STAFF_VOTE_DEFAULTS,
	type StaffVoteRules,
} from "@hype/contracts/staff-votes";
import {
	WORKSHOP_REVIEW_SETTINGS_KEY,
	WorkshopReviewSettingsModel,
} from "@hype/db";

import { type SettingsModel, voteSettings } from "../admin/staff-vote-settings";

const settings = voteSettings<StaffVoteRules>({
	defaults: STAFF_VOTE_DEFAULTS,
	key: WORKSHOP_REVIEW_SETTINGS_KEY,
	label: "workshop review",
	model: WorkshopReviewSettingsModel as unknown as SettingsModel,
});

export const getWorkshopReviewSettings = settings.get;
/** GET /api/admin/workshop-reviews/settings */
export const getWorkshopReviewSettingsView = settings.view;
/** PUT /api/admin/workshop-reviews/settings (root, logged with the reason). */
export const saveWorkshopReviewSettings = settings.save;
