"use client";

import { SheetBody } from "@hype/ui/components/sheet-parts";
import dynamic from "next/dynamic";

import { LoadingPart, SKULLET_BLOCK } from "@/components/site/skullet";

const ROWS = ["a", "b", "c", "d", "e"];

/**
 * The inside of the phone bell's drawer while its chunk downloads (view
 * switch, rows), drawn by Skullet at the panel's real sizes.
 */
function OpeningPanel() {
	return (
		<SheetBody className="scroll-fade-none overflow-hidden">
			<LoadingPart label="Loading notifications" loading>
				<div className="flex items-center gap-2 px-3.5 pb-2">
					<div className="h-10 flex-1 rounded-full" {...SKULLET_BLOCK} />
					<div className="h-7 w-28 rounded-md" {...SKULLET_BLOCK} />
				</div>
				<div className="p-1.5">
					{ROWS.map((key) => (
						<div className="flex gap-3 px-2.5 py-2.5" key={key}>
							<div
								className="mt-0.5 size-9 shrink-0 rounded-lg"
								{...SKULLET_BLOCK}
							/>
							<div className="min-w-0 flex-1 text-sm">
								<p className="truncate font-semibold">A notification title</p>
								<p className="mt-0.5 text-xs leading-snug">
									The message of a notification, about this long.
								</p>
							</div>
						</div>
					))}
				</div>
			</LoadingPart>
		</SheetBody>
	);
}

/**
 * The notifications list of the phone bell's drawer. It loads on first
 * open, so the shell does not carry it.
 */
export const NotificationsPanel = dynamic(
	() => import("./notifications-panel").then((m) => m.NotificationsPanel),
	{ loading: OpeningPanel }
);
