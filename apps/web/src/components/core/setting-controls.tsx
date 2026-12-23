"use client";

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { OptionSelect as PickSelect } from "@hype/ui/components/option-select";
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import type { Option } from "./options";

/**
 * One settings line: label + description on the left, control on the right.
 * `id` lets the settings search jump to it; `preview` is the small drawing of
 * what the setting does (setting-preview/setting-preview.tsx).
 */
export function SettingRow({
	label,
	description,
	badge,
	children,
	className,
	id,
	preview,
}: {
	label: ReactNode;
	description?: ReactNode;
	badge?: ReactNode;
	children: ReactNode;
	className?: string;
	id?: string;
	preview?: ReactNode;
}) {
	const text = (
		<div className="min-w-0 space-y-0.5">
			<div className="flex items-center gap-2 font-medium text-sm">
				{label}
				{badge}
			</div>
			{description ? (
				<p className="text-muted-foreground text-xs">{description}</p>
			) : null}
		</div>
	);
	return (
		<div
			className={cn(
				"flex scroll-mt-20 flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6",
				className
			)}
			id={id}
		>
			{preview ? (
				<div className="flex min-w-0 items-center gap-3 sm:gap-4">
					{preview}
					{text}
				</div>
			) : (
				text
			)}
			<div className="flex shrink-0 items-center gap-2">{children}</div>
		</div>
	);
}

export function OptionSelect({
	value,
	options,
	onChange,
	disabled,
	className,
	"aria-label": ariaLabel,
}: {
	value: number | string;
	options: Option[];
	onChange: (value: number | string) => void;
	disabled?: boolean;
	className?: string;
	"aria-label"?: string;
}) {
	// A menu on a computer, a bottom drawer on a phone (#631).
	return (
		<PickSelect
			aria-label={ariaLabel}
			className={cn("h-7 min-w-40", className)}
			disabled={disabled}
			onValueChange={(next) => {
				const match = options.find((o) => String(o.value) === next);
				if (match) {
					onChange(match.value);
				}
			}}
			options={options.map((o) => ({
				disabled: o.disabled,
				label: o.label,
				note: o.note,
				value: String(o.value),
			}))}
			value={String(value)}
		/>
	);
}

export function SettingsCard({
	title,
	description,
	children,
	id,
	action,
}: {
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
	id?: string;
	action?: ReactNode;
}) {
	return (
		<Card className="scroll-mt-20" id={id} size="sm">
			<CardHeader>
				<div className="flex items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle>{title}</CardTitle>
						{description ? (
							<CardDescription>{description}</CardDescription>
						) : null}
					</div>
					{action}
				</div>
			</CardHeader>
			<CardContent className="divide-y">{children}</CardContent>
		</Card>
	);
}

export function SettingsSkeleton({ rows = 4 }: { rows?: number }) {
	return (
		<div className="space-y-3">
			{Array.from({ length: rows }, (_, i) => `skeleton-${i}`).map((key) => (
				<Skeleton className="h-24 w-full" key={key} />
			))}
		</div>
	);
}
