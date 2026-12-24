// The conversations of staff applications (#1629): their own records, no
// longer support tickets. The application itself is a StaffApplication
// (./staff-applications.ts); its `ticketId` is the thread here. Staff read and
// answer it at /admin/applications/<id>, the applicant at /tickets/<number>.
//
// - ApplicationThread: one conversation, in the shape every support record
//   shares (./support-case.ts). One copied from a ticket keeps its `_id`,
//   number and dates, so an old ticket link, its application and its relays
//   still find it.
// - ApplicationMessage: one reply in it.
import { defineModel } from "../lib/model";
import { supportCaseMessageSchema, supportCaseSchema } from "./support-case";

export const ApplicationThreadModel = defineModel(
	"ApplicationThread",
	supportCaseSchema("application_threads")
);

export const ApplicationMessageModel = defineModel(
	"ApplicationMessage",
	supportCaseMessageSchema("application_messages", "ApplicationThread")
);
