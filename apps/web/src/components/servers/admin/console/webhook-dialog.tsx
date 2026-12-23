"use client";

import type {
	ConsoleKind,
	ConsoleServer,
	ConsoleWebhook,
} from "@hype/contracts/server-console";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Spinner } from "@hype/ui/components/spinner";
import { WebhookIcon } from "lucide-react";
import { useState } from "react";

import { useSaveConsole } from "./console-queries";
import { KindToggles } from "./feed-filters";

const ADDRESS_ID = "console-webhook";

interface WebhookInput {
	/** Left out = keep the stored one; null = remove it. */
	address?: string | null;
	kinds: ConsoleKind[];
}

function WebhookForm({
	onClose,
	serverId,
	webhook,
}: {
	onClose: () => void;
	serverId: string;
	webhook: ConsoleWebhook;
}) {
	const [address, setAddress] = useState("");
	const [kinds, setKinds] = useState<ConsoleKind[]>(webhook.kinds);
	const save = useSaveConsole<WebhookInput>(`/${serverId}/webhook`, onClose);
	const typed = address.trim();
	return (
		<form
			className="space-y-4"
			noValidate
			onSubmit={(e) => {
				e.preventDefault();
				if (typed || webhook.set) {
					save.mutate({ kinds, ...(typed ? { address: typed } : {}) });
				}
			}}
		>
			<Field>
				<FieldLabel htmlFor={ADDRESS_ID}>
					{webhook.set ? "New webhook address" : "Webhook address"}
				</FieldLabel>
				<Input
					autoComplete="off"
					id={ADDRESS_ID}
					maxLength={300}
					onChange={(e) => setAddress(e.target.value)}
					placeholder="https://discord.com/api/webhooks/…"
					spellCheck={false}
					value={address}
				/>
				<FieldDescription>
					{webhook.set
						? "One is set. It is kept secret, so it is not shown here. Leave this empty to keep it."
						: "In Discord: Edit channel, Integrations, Webhooks. It is kept secret after you save."}
				</FieldDescription>
			</Field>
			<div className="space-y-2">
				<p className="font-medium text-sm">Lines to send</p>
				<KindToggles
					kinds={kinds}
					label="Lines to send to Discord"
					onChange={setKinds}
				/>
				<p className="text-muted-foreground text-sm">
					{kinds.length === 0
						? "Every line. Pick some to send only those."
						: "Only the lines picked here."}
				</p>
			</div>
			<DialogFooter>
				{webhook.set ? (
					<Button
						className="sm:mr-auto"
						disabled={save.isPending}
						onClick={() => save.mutate({ address: null, kinds: [] })}
						type="button"
						variant="destructive"
					>
						Remove
					</Button>
				) : null}
				<Button onClick={onClose} type="button" variant="outline">
					Cancel
				</Button>
				<Button
					busy={save.isPending}
					disabled={!(typed || webhook.set)}
					type="submit"
				>
					{save.isPending ? <Spinner /> : null}
					Save
				</Button>
			</DialogFooter>
		</form>
	);
}

/** Sends this server's console to a Discord channel (admins). */
export function WebhookButton({
	server,
	webhook,
}: {
	server: Pick<ConsoleServer, "id" | "name">;
	webhook: ConsoleWebhook;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button onClick={() => setOpen(true)} variant="outline">
				<WebhookIcon data-icon="inline-start" />
				{webhook.set ? "Discord webhook" : "Add Discord webhook"}
			</Button>
			<Dialog onOpenChange={setOpen} open={open}>
				<DialogContent className="sm:max-w-lg">
					<DialogHeader>
						<DialogTitle>Console to Discord</DialogTitle>
						<DialogDescription>
							Lines of {server.name} go to a Discord channel, several in one
							message.
						</DialogDescription>
					</DialogHeader>
					{webhook.failing ? (
						<p className="text-sm text-warning">
							Discord refuses the last messages. The webhook may be deleted:
							paste a new address.
						</p>
					) : null}
					<WebhookForm
						onClose={() => setOpen(false)}
						serverId={server.id}
						webhook={webhook}
					/>
				</DialogContent>
			</Dialog>
		</>
	);
}
