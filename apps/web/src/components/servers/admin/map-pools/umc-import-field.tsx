"use client";

import { Button } from "@hype/ui/components/button";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";
import { FileUpIcon } from "lucide-react";
import { type ChangeEvent, useRef, useState } from "react";

import { countLabel } from "@/lib/format";

import type { UmcRead } from "./multimod-draft";

/** A umc_mapcycle.txt is far smaller than this. */
const MAX_BYTES = 2_000_000;

function Lines({ items, title }: { items: readonly string[]; title: string }) {
	return (
		<div className="rounded-lg bg-warning/10 px-3 py-2">
			<p className="font-medium">{title}</p>
			<ul className="mt-1 max-h-[min(10rem,20dvh)] space-y-0.5 overflow-y-auto overscroll-contain break-words">
				{items.map((line, n) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: the same line can be left out twice
					<li key={`${n}-${line}`}>{line}</li>
				))}
			</ul>
		</div>
	);
}

/** What the file makes, and what of it does not come in, before the save. */
function UmcResult({ read }: { read: UmcRead }) {
	const { categories, dropped, held, maps, problem } = read;
	const off = maps.filter((entry) => entry.off).length;
	if (categories.length === 0) {
		return (
			<p className="rounded-lg bg-warning/10 px-3 py-2">
				No category found. This has to be the text of a umc_mapcycle.txt.
			</p>
		);
	}
	return (
		<>
			<p className="rounded-lg bg-tint px-3 py-2 tabular-nums">
				{countLabel(categories.length, "category", "categories")} with{" "}
				{countLabel(maps.length, "map")}
				{off > 0 ? `, ${off} of them off` : ""}.
			</p>
			{dropped.length > 0 ? (
				<Lines
					items={dropped}
					title={`Not kept, ${countLabel(dropped.length, "thing")}:`}
				/>
			) : null}
			{held.length > 0 ? (
				<Lines items={held} title="On hold, so they come in switched off:" />
			) : null}
			{problem ? (
				<p className="rounded-lg bg-destructive/10 px-3 py-2 text-destructive">
					{problem}
				</p>
			) : null}
		</>
	);
}

/** Paste a umc_mapcycle.txt or choose the file, and see what it makes. */
export function UmcImportField({
	id,
	label,
	onChange,
	read,
	value,
}: {
	id: string;
	label: string;
	onChange: (value: string) => void;
	/** `readUmc` of the text. */
	read: UmcRead;
	value: string;
}) {
	const fileInput = useRef<HTMLInputElement>(null);
	const [error, setError] = useState<string | null>(null);
	const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) {
			return;
		}
		if (file.size > MAX_BYTES) {
			setError("That file is too big to be a umc_mapcycle.txt.");
			return;
		}
		setError(null);
		onChange(await file.text());
	};
	return (
		<>
			<Field>
				<FieldLabel htmlFor={id}>{label}</FieldLabel>
				<Textarea
					className="max-h-52 text-xs"
					id={id}
					onChange={(e) => onChange(e.target.value)}
					rows={5}
					spellCheck={false}
					value={value}
				/>
				<FieldDescription>
					Paste the text of a server's umc_mapcycle.txt, or choose the file.
					Lines that are commented out come in switched off.
				</FieldDescription>
				<div>
					<Button
						onClick={() => fileInput.current?.click()}
						size="sm"
						type="button"
						variant="outline"
					>
						<FileUpIcon data-icon="inline-start" />
						Choose a file
					</Button>
					<input
						accept=".txt,.cfg,.kv,text/plain"
						aria-label="Choose a umc_mapcycle.txt"
						className="hidden"
						onChange={onFile}
						ref={fileInput}
						type="file"
					/>
				</div>
				{error ? <FieldError>{error}</FieldError> : null}
			</Field>
			{value.trim() ? (
				<div aria-live="polite" className="space-y-2 text-sm" role="status">
					<UmcResult read={read} />
				</div>
			) : null}
		</>
	);
}
