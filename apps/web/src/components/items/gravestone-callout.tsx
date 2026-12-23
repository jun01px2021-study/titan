/**
 * A Gravestone Message as the game draws it: TF2's own callout above the
 * stone, white on red whatever the item's colour. Shared by the item pages'
 * preview and the Item Designer. No hooks: it renders on the server too.
 * An Unusual one (#1722) has its effect at the stone and around the message.
 */
import type { ReactNode } from "react";

import { CALLOUT_EDGE, CALLOUT_RED } from "./bubble-art";

export function GravestoneCallout({
	name,
	text,
	effect,
}: {
	/** The Unusual effect (UnusualBackdrop); drawn twice, behind both parts. */
	effect?: ReactNode;
	name: string;
	/** The message, without quotation marks. */
	text: ReactNode;
}) {
	return (
		<div className="grid justify-items-center gap-2 py-2">
			<div className="relative isolate z-10 max-w-full">
				{effect ? (
					<div className="pointer-events-none absolute -inset-x-6 -inset-y-8 -z-10">
						{effect}
					</div>
				) : null}
				<div
					className="rounded-lg border-2 px-3 py-2 text-center font-bold text-[15px] text-white leading-tight [overflow-wrap:anywhere]"
					style={{ background: CALLOUT_RED, borderColor: CALLOUT_EDGE }}
				>
					<p>{name}</p>
					<p>"{text}"</p>
				</div>
			</div>
			<div className="relative isolate">
				{effect ? (
					<div className="pointer-events-none absolute -inset-x-10 -inset-y-6 -z-10">
						{effect}
					</div>
				) : null}
				<div className="h-16 w-14 rounded-t-[2rem] border-2 border-[#6f6a62] border-b-4 bg-[#4b4742]" />
			</div>
		</div>
	);
}
