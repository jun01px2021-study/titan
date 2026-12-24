"use client";

// The text of one subtitle in a window (#1706), for staff: the text players
// read now beside the new one.
import { textProblem, tidyText } from "@hype/contracts/balance/line-text";
import { LINE_TEXT, lineText } from "@hype/contracts/balance/lists";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useState } from "react";

import { LineField } from "@/components/balance/line-field";
import type { EditorProps } from "@/components/balance/weapon-editor";
import { WeaponTile } from "@/components/balance/weapon-tile";

export function LineEditor({
	live,
	onOpenChange,
	onSave,
	open,
	saveLabel,
	weapon,
}: Omit<EditorProps, "list">) {
	const [text, setText] = useState(lineText(weapon.attributes));
	const now = lineText(live);
	const tidy = tidyText(text);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-3">
						<WeaponTile id={weapon.id} />
						<span className="min-w-0 break-words">{weapon.name}</span>
					</DialogTitle>
					<DialogDescription>
						Write it the way players see it on the screen, row by row.
					</DialogDescription>
				</DialogHeader>
				<div className="grid items-start gap-3 sm:grid-cols-2">
					<section className="grid gap-1.5">
						<h3 className="font-medium text-sm">Now</h3>
						<p className="whitespace-pre-wrap break-words rounded-lg bg-tint p-3 text-sm">
							{now}
						</p>
					</section>
					<LineField onChange={setText} value={text} />
				</div>
				<DialogFooter>
					{tidy === now ? null : (
						<Button onClick={() => setText(now)} variant="ghost">
							Back to what is live
						</Button>
					)}
					<Button
						disabled={textProblem(text) !== null}
						onClick={() => {
							onSave([{ name: LINE_TEXT, value: tidy }]);
							onOpenChange(false);
						}}
					>
						{saveLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
