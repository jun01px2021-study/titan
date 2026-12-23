// Bug reports (#1629): their own records, no longer support tickets. The Bug
// Report form, the in-game `!report` bug menu, the Discord and Steam chat
// commands and the bug, map and exploit categories of the new-ticket form all
// land here; staff read them at /admin/bug-reports.
//
// - BugReport: one report, in the shape every support record shares
//   (./support-case.ts), with its area and severity in `bug`. A report copied
//   from a ticket keeps its `_id`, number and dates, so an old ticket link, its
//   SupportReport row and its relays still find it.
// - BugReportMessage: one reply in its conversation.
import { defineModel } from "../lib/model";
import { supportCaseMessageSchema, supportCaseSchema } from "./support-case";

export const BugReportModel = defineModel(
	"BugReport",
	supportCaseSchema("bug_reports")
);

export const BugReportMessageModel = defineModel(
	"BugReportMessage",
	supportCaseMessageSchema("bug_report_messages", "BugReport")
);
