// Work package: support
//
// The conversations of map requests (#1629). The request itself, with its
// status and staff note, is a `MapRequest` row (./servers.ts) whose `ticketId`
// points here:
// - MapRequestThread: one conversation, in the shape every support record
//   shares (./support-case).
// - MapRequestMessage: the messages after the first text.
import { defineModel } from "../lib/model";
import { supportCaseMessageSchema, supportCaseSchema } from "./support-case";

export const MapRequestThreadModel = defineModel(
	"MapRequestThread",
	supportCaseSchema("map_request_threads")
);

export const MapRequestMessageModel = defineModel(
	"MapRequestMessage",
	supportCaseMessageSchema("map_request_messages", "MapRequestThread")
);
