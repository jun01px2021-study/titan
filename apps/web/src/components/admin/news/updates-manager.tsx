"use client";

import { Button } from "@hype/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { StaffPage } from "../kit/surface";
import { useUrlFilters } from "../kit/use-url-filters";
import { UpdateDialog, type UpdateEditor } from "./update-dialog";
import { UpdatesList } from "./updates-list";

const DEFAULTS = { q: "", state: "" };

/**
 * Staff console: what is new on Titan. An update is written once; its
 * switches say where players read it. The search and the state live in the
 * address bar.
 */
export function UpdatesManager() {
	const [filters, setFilters] = useUrlFilters(DEFAULTS);
	const [editor, setEditor] = useState<UpdateEditor | null>(null);
	return (
		<StaffPage
			actions={
				<Button onClick={() => setEditor({ mode: "new" })}>
					<PlusIcon aria-hidden /> New update
				</Button>
			}
			description="What is new on Titan. Write it once and choose where players see it."
			title="Updates"
		>
			<UpdatesList
				filters={filters}
				onEditor={setEditor}
				setFilters={setFilters}
			/>
			<UpdateDialog editor={editor} onClose={() => setEditor(null)} />
		</StaffPage>
	);
}
