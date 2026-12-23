"use client";

// "Start from a template" of the Contract Designer (#1003): the open starter
// templates in a dialog on a computer and a bottom sheet on a phone.
import type { PlayerContractOptions } from "@hype/contracts/player-contracts";
import { Button } from "@hype/ui/components/button";
import { LayoutTemplateIcon } from "lucide-react";
import { useState } from "react";

import { PickerShell } from "@/components/admin/pickers/picker-shell";
import { type ContractTemplate, openTemplates } from "./templates";

export function TemplatePicker({
	modules,
	onPick,
}: {
	modules: PlayerContractOptions["modules"];
	onPick: (template: ContractTemplate) => void;
}) {
	const [open, setOpen] = useState(false);
	const templates = openTemplates(modules);
	if (templates.length === 0) {
		return null;
	}
	return (
		<>
			<Button
				onClick={() => setOpen(true)}
				size="sm"
				type="button"
				variant="secondary"
			>
				<LayoutTemplateIcon />
				Start from a template
			</Button>
			<PickerShell
				description="Pick one, then change anything you like."
				onOpenChange={setOpen}
				open={open}
				title="Contract templates"
			>
				<ul className="max-h-[40dvh] space-y-1 overflow-y-auto">
					{templates.map((t) => (
						<li key={t.id}>
							<button
								className="w-full rounded-lg px-3 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
								onClick={() => {
									onPick(t);
									setOpen(false);
								}}
								type="button"
							>
								<span className="block font-medium text-sm">{t.name}</span>
								<span className="block text-muted-foreground text-sm">
									{t.description}
								</span>
							</button>
						</li>
					))}
				</ul>
			</PickerShell>
		</>
	);
}
