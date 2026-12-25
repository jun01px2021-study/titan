// Work package: support
//
// The conversations of server orders (#1629): sponsored servers and the
// "startup" orders of the old site, on the staff page
// /admin/sponsorships/orders. The order itself, with its invoices, is a
// `StartupOrder` row whose `ticketId` points here:
// - SponsorOrderThread: one conversation, in the shape every support record
//   shares (./support-case).
// - SponsorOrderMessage: the messages after the first text.
import { defineModel } from "../lib/model";
import { supportCaseMessageSchema, supportCaseSchema } from "./support-case";

export const SponsorOrderThreadModel = defineModel(
	"SponsorOrderThread",
	supportCaseSchema("sponsor_order_threads")
);

export const SponsorOrderMessageModel = defineModel(
	"SponsorOrderMessage",
	supportCaseMessageSchema("sponsor_order_messages", "SponsorOrderThread")
);
