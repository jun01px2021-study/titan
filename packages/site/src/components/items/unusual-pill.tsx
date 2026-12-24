// The effect of an Unusual copy (#1449) in words, in TF2's Unusual purple. On
// a picture the purple border is the one sign of it (item-frame.css, #1971).
import {
	type UnusualEffectView,
	unusualLine,
} from "@hype/contracts/unusual-effects";
import { SparklesIcon } from "lucide-react";

/** "Unusual Effect: Burning Flames". */
export function UnusualPill({ unusual }: { unusual: UnusualEffectView }) {
	return (
		<span className="inline-flex items-center gap-1 rounded-full bg-[#8650AC]/15 px-2 py-0.5 font-medium text-[#8650AC] text-xs dark:text-[#C9A7E0]">
			<SparklesIcon aria-hidden className="size-3" />
			{unusualLine(unusual)}
		</span>
	);
}
