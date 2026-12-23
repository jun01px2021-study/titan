"use client";

// The list of shortcuts (#1618), opened with ? or the keyboard button.

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Kbd, KbdGroup } from "@hype/ui/components/kbd";
import { Fragment } from "react";

import { SHORTCUT_GROUPS, writtenKeys } from "@/lib/mvm/shortcuts";
import { isApple } from "@/lib/shortcut";

export function ShortcutsHelp({
	onOpenChange,
	open,
}: {
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="gap-4 sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Keyboard shortcuts</DialogTitle>
					<DialogDescription>
						They rest while you type in a box.
					</DialogDescription>
				</DialogHeader>
				{open ? <ShortcutList /> : null}
			</DialogContent>
		</Dialog>
	);
}

/** Only rendered in the open dialog, so never on the server. */
function ShortcutList() {
	const mac = isApple(navigator.platform);
	return (
		<div className="grid gap-4">
			{SHORTCUT_GROUPS.map(({ rows, title }) => (
				<section className="grid gap-1.5" key={title}>
					<h3 className="font-medium text-muted-foreground text-xs">{title}</h3>
					<dl className="grid gap-1.5">
						{rows.map((row) => (
							<div
								className="flex items-center justify-between gap-3"
								key={row.does}
							>
								<dt>{row.does}</dt>
								<dd className="flex shrink-0 items-center gap-1.5">
									{writtenKeys(row, mac).map((keys, i) => (
										<Fragment key={keys.join("+")}>
											{i > 0 ? (
												<span className="text-muted-foreground text-xs">
													{row.shown ? "to" : "or"}
												</span>
											) : null}
											<KbdGroup>
												{keys.map((key) => (
													<Kbd key={key}>{key}</Kbd>
												))}
											</KbdGroup>
										</Fragment>
									))}
								</dd>
							</div>
						))}
					</dl>
				</section>
			))}
		</div>
	);
}
