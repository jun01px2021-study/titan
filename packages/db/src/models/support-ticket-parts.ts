// Parts of a support ticket (./support.ts) kept in their own schemas: the
// files sent with it and the staff triage of a bug report.
import { BUG_AREAS, BUG_SEVERITIES } from "@hype/contracts/bug-reports";
import { Schema } from "mongoose";

/**
 * A file sent with a ticket (Discord /bug and /ticket). The bytes live in
 * upload storage under `key` (the server's services/support/ticket-attachments);
 * the ticket keeps what the thread view shows.
 */
export const ticketAttachmentSchema = new Schema(
	{
		contentType: { required: true, type: String },
		key: { required: true, type: String },
		name: { required: true, type: String },
		size: { required: true, type: Number },
	},
	{ _id: true }
);

/**
 * Staff triage of a bug report (new, #1363; /admin/bug-reports): how
 * bad it is and where. Absent until staff set one; older tickets have none.
 */
export const ticketBugSchema = new Schema(
	{
		area: { enum: BUG_AREAS, type: String },
		severity: { enum: BUG_SEVERITIES, type: String },
	},
	{ _id: false }
);
