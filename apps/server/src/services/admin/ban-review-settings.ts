// Ban review settings: the share of staff a side of a vote needs, the fewest
// votes it needs, and from how many days a website ban goes to a vote. Edited
// by root at /admin/ban-reviews (./staff-vote-settings.ts).
import {
	BAN_REVIEW_DEFAULTS,
	type BanReviewSettings,
} from "@hype/contracts/ban-reviews";
import { BAN_REVIEW_SETTINGS_KEY, BanReviewSettingsModel } from "@hype/db";

import { type SettingsModel, voteSettings } from "./staff-vote-settings";

const settings = voteSettings<BanReviewSettings>({
	defaults: BAN_REVIEW_DEFAULTS,
	key: BAN_REVIEW_SETTINGS_KEY,
	label: "ban review",
	model: BanReviewSettingsModel as unknown as SettingsModel,
});

/** Current settings (defaults when root never saved them). */
export const getBanReviewSettings = settings.get;
/** GET /api/admin/ban-reviews/settings */
export const getBanReviewSettingsView = settings.view;
/** PUT /api/admin/ban-reviews/settings (root, logged with the reason). */
export const saveBanReviewSettings = settings.save;
