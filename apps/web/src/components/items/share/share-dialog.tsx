"use client";

import type { ItemTarget } from "@hype/contracts/item-mentions";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useQueryClient } from "@tanstack/react-query";

import { Composer } from "@/components/social/composer";

import { sharedText } from "./shared-item";

/**
 * The post composer with an item in it (a bottom drawer on phones). The
 * player writes around the item and presses Post; closing posts nothing.
 */
export function ShareDialog({
	name,
	onOpenChange,
	open,
	target,
}: {
	name: string;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	target: ItemTarget;
}) {
	const queryClient = useQueryClient();
	const close = () => onOpenChange(false);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-[560px]">
				<DialogHeader>
					<DialogTitle>Share to feed</DialogTitle>
					<DialogDescription>
						Add a comment if you like, then press Post.
					</DialogDescription>
				</DialogHeader>
				<Composer
					className="mx-0 my-0"
					initialText={sharedText(name, target)}
					onCancel={close}
					onPosted={() => {
						close();
						queryClient.invalidateQueries({ queryKey: ["social", "feed"] });
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}
