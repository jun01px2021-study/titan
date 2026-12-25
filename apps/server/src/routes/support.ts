// Work package: support
//
// Sponsored servers (startups/invoices), support tickets, reports, applications,
// sponsorship. Mounted at /api/support by ./index.ts (pre-wired).
//
//   /tickets/**        own tickets and requests (support.php, tickets.php, ticket.php)
//   /topics/**         public support topics    (#166, ./support/topics.ts)
//   /reports/**        player/bug/content reports (report.php, report_*.php)
//   /applications/**   staff applications       (apply.php)
//   /candidates/**     public candidate board and player support (new)
//   /sponsorships/**   YouTube sponsorships     (sponsorship.php)
//   /startups/**       sponsored servers        (startups.php, external/accounts *)
//   /admin/**          staff consoles           (tickets.php, external/admin *, review.php, rss_tickets.php)
//                      and ticket bulk actions  (#785, ./support/ticket-bulk.ts)
//                      and bug reports          (#1363, ./support/bug-reports.ts)
//                      and player reports       (#1629, ./support/player-reports.ts)
//                      and Titanium requests and server orders (#1629, ./support/section-lists.ts)
//                      and public topics        (#166, ./support/topics.ts)
//   /meta              static form data (ticket categories)
import { Hono } from "hono";

import type { AppEnv } from "../lib/http";
import { TICKET_CATEGORY_GROUPS } from "../services/support/categories";
import { supportAdminRoutes } from "./support/admin";
import { applicationRoutes, candidateRoutes } from "./support/applications";
import { bugReportRoutes } from "./support/bug-reports";
import { cardDesignerReviewRoutes } from "./support/card-designer-review";
import { playerReportRoutes } from "./support/player-reports";
import { reportReviewRoutes } from "./support/report-review";
import { sectionListRoutes } from "./support/section-lists";
import { startupRoutes } from "./support/startups";
import { reportRoutes, sponsorshipRoutes } from "./support/submissions";
import { ticketBulkRoutes } from "./support/ticket-bulk";
import { ticketRoutes } from "./support/tickets";
import { topicAdminRoutes, topicRoutes } from "./support/topics";

export const supportRoutes = new Hono<AppEnv>()
	.get("/meta", (c) => c.json({ ticketCategories: TICKET_CATEGORY_GROUPS }))
	.route("/tickets", ticketRoutes)
	.route("/topics", topicRoutes)
	.route("/reports", reportRoutes)
	.route("/applications", applicationRoutes)
	.route("/candidates", candidateRoutes)
	.route("/sponsorships", sponsorshipRoutes)
	.route("/startups", startupRoutes)
	// Before supportAdminRoutes: its /tickets/:number would take /tickets/assignees.
	.route("/admin", ticketBulkRoutes)
	.route("/admin", supportAdminRoutes)
	.route("/admin", reportReviewRoutes)
	.route("/admin", cardDesignerReviewRoutes)
	.route("/admin", bugReportRoutes)
	.route("/admin", playerReportRoutes)
	.route("/admin", sectionListRoutes)
	.route("/admin", topicAdminRoutes);
