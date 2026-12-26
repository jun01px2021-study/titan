// Work package: support — sponsored server billing jobs (legacy
// external/accounts/src/html/_cron_invoice.php, _cron_cancellation.php and
// _cron_invoice_notification.php, which were hit by an external cron with a
// hardcoded key). All three are idempotent.
import { syncGithubIssues } from "../services/admin/board/github-sync";
import { retireSponsorPlugins } from "../services/servers/sponsored/plugin-retire";
import { syncSponsoredServers } from "../services/servers/sponsored/sync";
import { filePendingIssues } from "../services/support/github-issues";
import {
	expireOverdueInvoices,
	issueRenewalInvoices,
	sendInvoiceReminders,
} from "../services/support/startups";
import { sweepTicketFiles } from "../services/support/ticket-attachments";
import { defineJob, type Job } from "./types";

export const supportJobs: Job[] = [
	/** Renewal invoices for servers due within 10 days (one per billing cycle). */
	defineJob({
		name: "sponsored-invoices",
		run: async (ctx) => {
			const result = await issueRenewalInvoices();
			ctx.log("renewal invoices", result);
			return result;
		},
		schedule: "10 * * * *",
	}),
	/** Expire unpaid invoices older than 10 days and cancel lapsed servers. */
	defineJob({
		name: "sponsored-expire-invoices",
		run: async (ctx) => {
			const result = await expireOverdueInvoices();
			ctx.log("expired invoices", result);
			return result;
		},
		schedule: "20 * * * *",
	}),
	/** One payment reminder per unpaid renewal invoice within 7 days of expiry. */
	defineJob({
		name: "sponsored-invoice-reminders",
		run: async (ctx) => {
			const result = await sendInvoiceReminders();
			ctx.log("invoice reminders", result);
			return result;
		},
		schedule: "30 * * * *",
	}),
	/**
	 * Sponsored server rows by GameServer id from the active Startup orders
	 * (services/servers/sponsored/sync, #672): backfill and upkeep. After it the
	 * plugins of sponsors who no longer have their server are taken off.
	 */
	defineJob({
		name: "sponsored-servers-sync",
		run: async (ctx) => {
			const synced = await syncSponsoredServers();
			const pluginsRemoved = await retireSponsorPlugins();
			const result = { ...synced, pluginsRemoved };
			ctx.log("sponsored servers", result);
			return result;
		},
		schedule: "40 * * * *",
	}),
	/** Files of tickets that are gone (services/support/ticket-attachments). */
	defineJob({
		name: "ticket-files-sweep",
		resume: true,
		run: async (ctx) => {
			const removed = await sweepTicketFiles();
			ctx.log("ticket files swept", { removed });
			return { removed };
		},
		schedule: "50 4 * * *",
	}),
	/**
	 * GitHub issues of bug tickets (services/support/github-issues): retries
	 * the ones filing right after the ticket missed, and files the open bug
	 * tickets made before (the backfill). No-op without GITHUB_ISSUES_TOKEN.
	 */
	defineJob({
		name: "support-github-issues",
		run: async (ctx) => {
			const result = await filePendingIssues({ signal: ctx.signal });
			ctx.log("github issues", result);
			return result;
		},
		schedule: "* * * * *",
	}),
	/**
	 * The staff board's copy of the code repo's issues (#497,
	 * services/admin/board/github-sync): one GitHub call a run for what
	 * changed, all open issues once a day. No-op without GITHUB_ISSUES_TOKEN.
	 */
	defineJob({
		name: "github-issues-sync",
		run: async (ctx) => {
			const result = await syncGithubIssues({ signal: ctx.signal });
			ctx.log("github issue copy", { ...result });
			return result;
		},
		runOnStart: true,
		schedule: "*/5 * * * *",
	}),
];
