"use client";

import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import type { Route } from "next";
import { useRouter } from "next/navigation";

import { RecipientPicker } from "@/components/commerce/recipient-picker";

/** Friends and recent players first, or a search. A press opens the chat. */
export function NewMessageDialog({ onClose }: { onClose: () => void }) {
	const router = useRouter();
	return (
		<Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>New message</DialogTitle>
				</DialogHeader>
				<RecipientPicker
					onChange={(player) => {
						if (player) {
							onClose();
							router.push(`/messages/${player.steamId}` as Route);
						}
					}}
					value={null}
				/>
			</DialogContent>
		</Dialog>
	);
}
