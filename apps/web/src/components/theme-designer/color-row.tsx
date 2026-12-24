"use client";

import { Button } from "@hype/ui/components/button";
import { ColorPicker } from "@hype/ui/components/color-picker";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

/** A color with its name, and a way to take it off again. */
export function ColorRow({
	children,
	describedBy,
	id,
	label,
	onClear,
	onColor,
	swatches,
	value,
}: {
	/** A line under the name. */
	children?: ReactNode;
	describedBy?: string;
	id: string;
	label: string;
	/** Left out while there is nothing to take off. */
	onClear?: () => void;
	onColor: (hex: string) => void;
	swatches?: { hex: string; name: string }[];
	value: string;
}) {
	return (
		<div className="flex min-h-12 items-center justify-between gap-3 text-sm">
			<label className="min-w-0 flex-1 space-y-1" htmlFor={id}>
				<span className="block">{label}</span>
				{children}
			</label>
			{onClear ? (
				<Button
					aria-label={`Clear: ${label}`}
					className="size-11 lg:size-8"
					onClick={onClear}
					size="icon"
					variant="ghost"
				>
					<XIcon aria-hidden="true" />
				</Button>
			) : null}
			<ColorPicker
				describedBy={describedBy}
				id={id}
				label={label}
				onValueChange={onColor}
				swatches={swatches}
				value={value}
			/>
		</div>
	);
}
