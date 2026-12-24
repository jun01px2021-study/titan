"use client";

// The text of one subtitle (#1706): the text players read now beside the new
// one, with how much of it still fits on the screen.
import {
	textBytes,
	textProblem,
	tidyText,
} from "@hype/contracts/balance/line-text";
import {
	BALANCE_TEXT_BREAKS_MAX,
	BALANCE_TEXT_MAX,
	LINE_TEXT,
	lineText,
} from "@hype/contracts/balance/lists";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Label } from "@hype/ui/components/label";
import { Textarea } from "@hype/ui/components/textarea";
import { useId, useState } from "react";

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
	const id = useId();
	const [text, setText] = useState(lineText(weapon.attributes));
	const now = lineText(live);
	const tidy = tidyText(text);
	const problem = textProblem(text);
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
					<div className="grid gap-1.5">
						<Label htmlFor={id}>New text</Label>
						<Textarea
							aria-describedby={`${id}-note`}
							aria-invalid={problem ? true : undefined}
							id={id}
							onChange={(event) => setText(event.target.value)}
							rows={5}
							value={text}
						/>
						<p
							className={
								problem
									? "text-destructive text-xs"
									: "text-muted-foreground text-xs"
							}
							id={`${id}-note`}
						>
							{problem ??
								`${textBytes(tidy)} of ${BALANCE_TEXT_MAX} characters, ${BALANCE_TEXT_BREAKS_MAX + 1} rows at most`}
						</p>
					</div>
				</div>
				<DialogFooter>
					{tidy === now ? null : (
						<Button onClick={() => setText(now)} variant="ghost">
							Back to what is live
						</Button>
					)}
					<Button
						disabled={problem !== null}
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
