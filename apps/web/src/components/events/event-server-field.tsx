"use client";

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { ServerIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { PickerShell } from "@/components/admin/pickers/picker-shell";

/** Loaded when the dialog opens. */
const EventServerList = dynamic(
	() => import("./event-server-list").then((m) => m.EventServerList),
	{
		loading: () => (
			<p className="p-2 text-muted-foreground text-sm">Loading servers</p>
		),
		ssr: false,
	}
);

/**
 * The event's server: type an address, or pick one of the Titan servers up
 * now (name, region, mode and players), which fills the address in.
 */
export function EventServerField({
	value,
	onChange,
}: {
	value: string;
	onChange: (address: string) => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<div className="flex gap-2">
			<Input
				className="min-w-0 flex-1"
				id="ip"
				onChange={(e) => onChange(e.target.value)}
				placeholder="1.2.3.4:27015"
				value={value}
			/>
			<Button
				className="shrink-0"
				onClick={() => setOpen(true)}
				type="button"
				variant="outline"
			>
				<ServerIcon aria-hidden />
				Pick a server
			</Button>
			<PickerShell
				description="Titan servers that are up now. Picking one fills in its address."
				onOpenChange={setOpen}
				open={open}
				title="Pick a server"
			>
				<EventServerList
					onPick={(address) => {
						onChange(address);
						setOpen(false);
					}}
					value={value}
				/>
			</PickerShell>
		</div>
	);
}
