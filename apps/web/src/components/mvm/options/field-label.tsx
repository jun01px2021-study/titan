"use client";

// The name of a setting (#1618): its icon, a short label, the Rafmod mark and
// a question mark with the explanation.

import { Label } from "@hype/ui/components/label";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";
import { InfoTip } from "@/components/mvm/options/tip";
import { OptionIcon } from "./look";
import { RafmodMark } from "./rafmod-mark";

export interface FieldLook {
	/** The family its icon and colour come from. */
	group?: string;
	/** What it does, in the tip. */
	hint?: string;
	label: string;
	/** The name a mission file writes, small under the label. */
	note?: string;
	rafmod?: boolean;
}

export function FieldLabel({
	children,
	className,
	group,
	hint,
	htmlFor,
	label,
	note,
	rafmod = false,
}: FieldLook & {
	/** After the label: a value in words, a button. */
	children?: ReactNode;
	className?: string;
	htmlFor?: string;
}) {
	return (
		<div className={cn("flex min-h-6 min-w-0 items-center gap-2", className)}>
			{group ? <OptionIcon group={group} /> : null}
			<span className="grid min-w-0 gap-0.5">
				{htmlFor ? (
					<Label className="min-w-0" htmlFor={htmlFor}>
						{label}
					</Label>
				) : (
					<span className="font-medium text-sm leading-none">{label}</span>
				)}
				{note && note.toLowerCase() !== label.toLowerCase() ? (
					<span className="wrap-anywhere text-muted-foreground text-xs">
						{note}
					</span>
				) : null}
			</span>
			{rafmod ? <RafmodMark /> : null}
			<InfoTip label={label} text={hint} />
			{children}
		</div>
	);
}
