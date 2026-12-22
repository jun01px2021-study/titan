/**
 * Sort and filter choices of the staff lists whose rows come in pages from
 * the API (support tickets, sponsored invoices and servers, Chemistry Sets,
 * player bounties): the server
 * validates the values, the admin pages show the labels. No zod here: the
 * site imports it.
 */
import type { ListOption } from "./list-options";
import type { InvoiceStatus, ServerStatus } from "./support";

/* --------------------------------- tickets -------------------------------- */

export type TicketSort = "newest" | "waiting" | "replied";
export const TICKET_SORTS: readonly ListOption<TicketSort>[] = [
	{ label: "Newest", value: "newest" },
	{ label: "Waiting longest", value: "waiting" },
	{ label: "Latest reply", value: "replied" },
];

/* ---------------------------- sponsored servers --------------------------- */

export type InvoiceSort = "newest" | "oldest" | "total";
export const INVOICE_SORTS: readonly ListOption<InvoiceSort>[] = [
	{ label: "Newest", value: "newest" },
	{ label: "Oldest", value: "oldest" },
	{ label: "Total high to low", value: "total" },
];

export const INVOICE_STATUS_OPTIONS: readonly ListOption<InvoiceStatus>[] = [
	{ label: "Pending payment", value: "pending_payment" },
	{ label: "Paid", value: "paid" },
	{ label: "Pending setup", value: "pending_setup" },
	{ label: "Expired", value: "expired" },
	{ label: "Cancelled", value: "cancelled" },
];

export type SponsoredServerSort = "newest" | "oldest" | "due";
export const SPONSORED_SERVER_SORTS: readonly ListOption<SponsoredServerSort>[] =
	[
		{ label: "Newest", value: "newest" },
		{ label: "Oldest", value: "oldest" },
		{ label: "Next payment soonest", value: "due" },
	];

export const SPONSORED_SERVER_STATUS_OPTIONS: readonly ListOption<ServerStatus>[] =
	[
		{ label: "Pending payment", value: "pending_payment" },
		{ label: "Pending setup", value: "pending_setup" },
		{ label: "Active", value: "active" },
		{ label: "Pending cancellation", value: "pending_cancellation" },
		{ label: "Cancelled", value: "cancelled" },
		{ label: "Expired", value: "expired" },
	];

/* ------------------------------ chemistry sets ----------------------------- */

export type ChemistryRunSort = "newest" | "oldest" | "added";
export const CHEMISTRY_RUN_SORTS: readonly ListOption<ChemistryRunSort>[] = [
	{ label: "Newest", value: "newest" },
	{ label: "Oldest", value: "oldest" },
	{ label: "Most copies added", value: "added" },
];

/* ----------------------------- player bounties ----------------------------- */

/** "queue" is each tab's own order (Pending: waiting longest first). */
export type BountyQueueSort = "queue" | "newest" | "oldest" | "reward";
export const BOUNTY_QUEUE_SORTS: readonly ListOption<BountyQueueSort>[] = [
	{ label: "Queue order", value: "queue" },
	{ label: "Newest", value: "newest" },
	{ label: "Oldest", value: "oldest" },
	{ label: "Highest reward", value: "reward" },
];
