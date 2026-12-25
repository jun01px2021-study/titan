import type { ContentReportType } from "@hype/contracts/support";

/** Server limit for `reason` (POST /api/support/reports). */
export const REPORT_REASON_MAX = 2000;

/** What a report calls the reported thing ("Report this post"). */
export const REPORT_LABEL: Record<ContentReportType, string> = {
	comment: "comment",
	contract: "job",
	profile_comment: "comment",
	forum_comment: "comment",
	forum_thread: "thread",
	gallery_picture: "picture",
	group_message: "message",
	post: "post",
	private_message: "message",
	profile_look: "design",
	profile_theme: "theme",
	trade_offer: "trade",
	trade_post: "trade post",
	trade_rating: "rating",
};
