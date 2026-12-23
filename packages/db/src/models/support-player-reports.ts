// Player and content reports (#1629): their own records, no longer support
// tickets. The Report a player form, the Report buttons on posts, comments,
// threads, contracts, trade posts and trades, and the behaviour categories of
// the new-ticket form and the in-game `!report` menu all land here; staff read
// them at /admin/reports.
//
// - PlayerReport: one report, in the shape every support record shares
//   (./support-case.ts); `ref` names what it is about. A report copied from a
//   ticket keeps its `_id`, number and dates, so an old ticket link, its
//   SupportReport row and its relays still find it.
// - PlayerReportMessage: one reply in its conversation.
import { defineModel } from "../lib/model";
import { supportCaseMessageSchema, supportCaseSchema } from "./support-case";

export const PlayerReportModel = defineModel(
	"PlayerReport",
	supportCaseSchema("player_reports")
);

export const PlayerReportMessageModel = defineModel(
	"PlayerReportMessage",
	supportCaseMessageSchema("player_report_messages", "PlayerReport")
);
