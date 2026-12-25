// Chat replacements (titantf/titan#177): the words staff swap in chat. A line
// is swapped each time it is shown; `chat_messages` keeps what was typed.
import {
	CHAT_REPLACE_LIMITS,
	CHAT_REPLACE_MODES,
} from "@hype/contracts/chat-replace";
import { Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const chatReplaceRuleSchema = new Schema(
	{
		/** The staff member of the last change. */
		changedById: { default: null, ref: "User", type: ObjectId },
		enabled: { default: true, required: true, type: Boolean },
		mode: { enum: CHAT_REPLACE_MODES, required: true, type: String },
		pattern: {
			maxlength: CHAT_REPLACE_LIMITS.pattern,
			required: true,
			type: String,
		},
		replacement: {
			maxlength: CHAT_REPLACE_LIMITS.replacement,
			required: true,
			type: String,
		},
	},
	{ collection: "chat_replace_rules", timestamps: true }
);
/** One rule per text and way of matching; capital letters make no second one. */
chatReplaceRuleSchema.index(
	{ pattern: 1, mode: 1 },
	{ collation: { locale: "en", strength: 2 }, unique: true }
);
/** The order they run in. */
chatReplaceRuleSchema.index({ createdAt: 1, _id: 1 });

export const ChatReplaceRuleModel = defineModel(
	"ChatReplaceRule",
	chatReplaceRuleSchema
);
