"use client";

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@hype/ui/components/popover";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import {
	cloneElement,
	type HTMLAttributes,
	type ReactElement,
	type ReactNode,
	useId,
	useState,
} from "react";

const HAS_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/iu;
const SITE_PATH_RE = /^\//u;

/** `example.com/x` is meant as `https://example.com/x`. */
const withScheme = (url: string) =>
	HAS_SCHEME_RE.test(url) || SITE_PATH_RE.test(url) ? url : `https://${url}`;

/** The box for an address and the button that adds it, in a popover. */
export function AddressForm({
	label,
	action,
	placeholder = "https://",
	autoFocus,
	roomy,
	onPick,
}: {
	/** Names the field, such as "Link address". */
	label: string;
	/** The button that adds it, such as "Add link". */
	action: string;
	placeholder?: string;
	autoFocus?: boolean;
	/** Finger-sized, in a drawer. */
	roomy?: boolean;
	onPick: (url: string) => void;
}) {
	const [url, setUrl] = useState("");
	const fieldId = useId();
	const trimmed = url.trim();
	return (
		<form
			className="flex items-center gap-1.5"
			onSubmit={(event) => {
				event.preventDefault();
				// A form inside the composer's form: only this one submits.
				event.stopPropagation();
				if (trimmed) {
					onPick(withScheme(trimmed));
				}
			}}
		>
			<label className="sr-only" htmlFor={fieldId}>
				{label}
			</label>
			<Input
				autoFocus={autoFocus}
				className={roomy ? "h-11" : "h-8"}
				id={fieldId}
				inputMode="url"
				onChange={(event) => setUrl(event.target.value)}
				placeholder={placeholder}
				value={url}
			/>
			<Button
				className={roomy ? "h-11" : undefined}
				disabled={!trimmed}
				size="sm"
				type="submit"
			>
				{action}
			</Button>
		</form>
	);
}

/**
 * A toolbar button that asks for an address before it acts: the link tool of
 * the composers. On a phone it asks in a bottom sheet.
 */
export function UrlPopover({
	label,
	action,
	placeholder,
	trigger,
	children,
	onPick,
	onOpenChange,
}: {
	/** Names the field, such as "Link address". */
	label: string;
	/** The button that adds it, such as "Add link". */
	action: string;
	placeholder?: string;
	/** The toolbar button, without its icon. */
	trigger: ReactElement;
	/** The icon. */
	children: ReactNode;
	onPick: (url: string) => void;
	onOpenChange?: (open: boolean) => void;
}) {
	const [open, setOpen] = useState(false);
	const phone = useIsMobile();
	const change = (next: boolean) => {
		setOpen(next);
		onOpenChange?.(next);
	};
	const form = (
		<AddressForm
			action={action}
			autoFocus
			label={label}
			onPick={(url) => {
				change(false);
				onPick(url);
			}}
			placeholder={placeholder}
			roomy={phone}
		/>
	);
	if (phone) {
		return (
			<>
				{cloneElement(
					trigger as ReactElement<HTMLAttributes<HTMLElement>>,
					{
						"aria-expanded": open,
						"aria-haspopup": "dialog",
						onClick: () => change(true),
					},
					children
				)}
				<BottomSheet
					className="max-h-fit"
					onOpenChange={change}
					open={open}
					title={label}
				>
					<SheetBody className="flex-auto px-3 pt-2 pb-4">{form}</SheetBody>
				</BottomSheet>
			</>
		);
	}
	return (
		<Popover onOpenChange={change} open={open}>
			<PopoverTrigger render={trigger}>{children}</PopoverTrigger>
			<PopoverContent align="start" className="w-72 p-2">
				{form}
			</PopoverContent>
		</Popover>
	);
}
