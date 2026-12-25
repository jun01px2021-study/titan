// Work package: support
//
// Requests for a Titanium item (#1629), on the staff page
// /admin/titanium/requests:
// - TitaniumRequest: one request, in the shape every support record shares
//   (./support-case).
// - TitaniumRequestMessage: the messages after the first text.
import { defineModel } from "../lib/model";
import { supportCaseMessageSchema, supportCaseSchema } from "./support-case";

export const TitaniumRequestModel = defineModel(
	"TitaniumRequest",
	supportCaseSchema("titanium_requests")
);

export const TitaniumRequestMessageModel = defineModel(
	"TitaniumRequestMessage",
	supportCaseMessageSchema("titanium_request_messages", "TitaniumRequest")
);
