// The conversations of creator sponsorship requests (#1629): their own records,
// no longer support tickets. The request itself is a SponsorshipRequest
// (./support-submissions.ts); its `ticketId` is the thread here. Staff read and
// answer it at /admin/sponsorships/<id>, the creator at /tickets/<number>.
//
// - SponsorshipThread: one conversation, in the shape every support record
//   shares (./support-case.ts). One copied from a ticket keeps its `_id`,
//   number and dates, so an old ticket link, its request and its relays still
//   find it.
// - SponsorshipMessage: one reply in it.
import { defineModel } from "../lib/model";
import { supportCaseMessageSchema, supportCaseSchema } from "./support-case";

export const SponsorshipThreadModel = defineModel(
	"SponsorshipThread",
	supportCaseSchema("sponsorship_threads")
);

export const SponsorshipMessageModel = defineModel(
	"SponsorshipMessage",
	supportCaseMessageSchema("sponsorship_messages", "SponsorshipThread")
);
