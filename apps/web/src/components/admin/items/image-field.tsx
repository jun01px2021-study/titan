"use client";

// THE one place the editor asks for an item's picture.
//
// An upload field that also takes an address (a path under /assets or a full
// https address), with a live check that the picture loads. The editor only
// knows `value` (what is stored in StoreItem.image) and `onChange`.
import { generatedArtKind } from "@hype/contracts/item-art";
import { CircleAlertIcon, CircleCheckIcon, LoaderIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { PictureField } from "@/components/core/picture-field";
import { itemImageUrl } from "@/lib/items";

type Check = "empty" | "drawn" | "loading" | "ok" | "failed";

/** Whether the picture behind `value` loads, checked as staff type. */
export function useImageCheck(value: string): Check {
	const [check, setCheck] = useState<Check>("empty");
	useEffect(() => {
		const image = value.trim();
		if (!image) {
			setCheck("empty");
			return;
		}
		if (generatedArtKind(image)) {
			// One of the shared pictures: the site draws the art itself.
			setCheck("drawn");
			return;
		}
		setCheck("loading");
		const probe = new Image();
		let current = true;
		probe.onload = () => {
			if (current) {
				setCheck("ok");
			}
		};
		probe.onerror = () => {
			if (current) {
				setCheck("failed");
			}
		};
		const timer = window.setTimeout(() => {
			probe.src = itemImageUrl(image);
		}, 400);
		return () => {
			current = false;
			window.clearTimeout(timer);
		};
	}, [value]);
	return check;
}

const NOTE: Record<Check, string> = {
	drawn:
		"This is one of the shared pictures: the site draws the art from the item's name and colour.",
	empty: "No picture: players see the placeholder.",
	failed: "This picture does not load. Check the address.",
	loading: "Checking the picture.",
	ok: "The picture loads.",
};

export function ImageField({
	id,
	value,
	onChange,
	disabled,
	maxLength,
}: {
	id: string;
	value: string;
	onChange: (value: string) => void;
	disabled?: boolean;
	maxLength: number;
}) {
	const check = useImageCheck(value);
	return (
		<div className="space-y-1.5">
			<PictureField
				aria-describedby={`${id}-check`}
				aria-invalid={check === "failed" ? true : undefined}
				disabled={disabled}
				id={id}
				maxLength={maxLength}
				onChange={onChange}
				placeholder="images/items/my_item.png"
				preview={false}
				type="text"
				value={value}
			/>
			<p
				aria-live="polite"
				className={
					check === "failed"
						? "flex items-center gap-1.5 text-destructive text-sm"
						: "flex items-center gap-1.5 text-muted-foreground text-sm"
				}
				id={`${id}-check`}
				role="status"
			>
				{check === "failed" ? (
					<CircleAlertIcon aria-hidden className="size-4 shrink-0" />
				) : null}
				{check === "ok" ? (
					<CircleCheckIcon
						aria-hidden
						className="size-4 shrink-0 text-success"
					/>
				) : null}
				{check === "loading" ? (
					<LoaderIcon aria-hidden className="size-4 shrink-0 animate-spin" />
				) : null}
				{NOTE[check]}
			</p>
		</div>
	);
}
