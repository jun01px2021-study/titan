// Server section `chatReplace` (titantf/titan#177): the words titan-chat swaps
// in chat lines (titan-chat/replace.sp).
import { chatReplaceSection } from "@hype/game-contract";

import { activeChatReplaceRules } from "../../chat/replace";
import { registerServerSection } from "../core/registry";

export function registerChatReplaceSection(): void {
	registerServerSection(chatReplaceSection.name, {
		load: () => activeChatReplaceRules(),
	});
}
