// How a key of a mission file shows itself (#919, #1618).

import type { KeyInfo } from "@hype/contracts/mvm/catalog/keys";

import type { KvNode } from "@/lib/mvm/keyvalues";

import type { FieldLook } from "./field-label";

export interface KeyControlProps {
	info: KeyInfo;
	look: FieldLook;
	node: KvNode;
	onChange: (value: KvNode["value"]) => void;
}

/** How a key names itself; the tip has the name the file writes. */
export const keyLook = (info: KeyInfo, key = info.key): FieldLook => ({
	group: info.group,
	hint: `${info.means}. In the file: ${key}`,
	label: info.label,
	rafmod: info.rafmod,
});
