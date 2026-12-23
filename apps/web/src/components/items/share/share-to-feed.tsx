"use client";

import type { ItemTarget } from "@hype/contracts/item-mentions";
import { Button } from "@hype/ui/components/button";
import { Share2Icon } from "lucide-react";
import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

import {
	preloadChunk,
	useLazyDialogState,
} from "@/components/core/lazy-dialog";

/* The composer is a chunk of its own, loaded when somebody shares. */
const loadDialog = () => import("./share-dialog");
const ShareDialog = dynamic(() => loadDialog().then((m) => m.ShareDialog), {
	ssr: false,
});
const preload = preloadChunk(loadDialog);

/**
 * "Share to feed" on an item (#1429): opens the post composer with the item
 * attached. `target` is the page the item's card opens.
 */
export function ShareToFeedButton({
	className,
	name,
	size = "sm",
	target,
	variant = "outline",
}: Pick<ComponentProps<typeof Button>, "className" | "size" | "variant"> & {
	name: string;
	target: ItemTarget;
}) {
	const { isOpen, mounted, setOpen } = useLazyDialogState();
	return (
		<>
			<Button
				aria-expanded={isOpen}
				aria-haspopup="dialog"
				className={className}
				onClick={() => setOpen(true)}
				onFocus={preload}
				onPointerEnter={preload}
				size={size}
				type="button"
				variant={variant}
			>
				<Share2Icon />
				Share to feed
			</Button>
			{mounted ? (
				<ShareDialog
					name={name}
					onOpenChange={setOpen}
					open={isOpen}
					target={target}
				/>
			) : null}
		</>
	);
}
