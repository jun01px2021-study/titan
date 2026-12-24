/** The schemas of "Write it for me" (#1176); its types are in ./workshop-assist. */
import { z } from "zod";

import { DEATH_RAGDOLL_LOOK_KEYS } from "./death-ragdolls";
import {
	ASSIST_DESCRIPTION_MAX,
	ASSIST_NAME_MAX,
	ASSIST_PROMPT_MAX,
	ASSIST_PROMPT_MIN,
} from "./workshop-assist";
import { DESIGNER_KIND_IDS } from "./workshop-designer-kinds";

const HEX6 = /^[0-9a-f]{6}$/;
const hex = z.string().regex(HEX6);

export const assistRequest = z.strictObject({
	kind: z.enum(DESIGNER_KIND_IDS),
	prompt: z.string().trim().min(ASSIST_PROMPT_MIN).max(ASSIST_PROMPT_MAX),
});

export const assistFill = z.object({
	afterName: z.boolean().optional(),
	color: hex.optional(),
	description: z.string().max(ASSIST_DESCRIPTION_MAX),
	dyeBlu: hex.optional(),
	dyeRed: hex.optional(),
	itemName: z.string().max(ASSIST_NAME_MAX).optional(),
	look: z.enum(DEATH_RAGDOLL_LOOK_KEYS).optional(),
	spec: z.string().optional(),
	text: z.string().optional(),
});

export const assistStatus = z.object({ enabled: z.boolean() });
