"use client";

import type { ConfigPart } from "@hype/contracts/staff-server-configs";
import { Button } from "@hype/ui/components/button";
import { FileInputIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { addPart } from "./config-draft";
import { ImportCfgDialog, type PartShow } from "./import-cfg-dialog";
import { PluginList, SettingList } from "./part-editor";

const TITLES: Record<PartShow, string> = {
	both: "Plugins and settings",
	plugins: "Plugins",
	settings: "Settings",
};

/**
 * The one editor of plugins and settings: of all servers, a template, a game
 * mode or a server's exceptions. A page that is only about plugins shows only
 * those, so a thing is never set in two places.
 */
export function PartPanel({
	actions,
	canEdit,
	hint,
	onChange,
	part,
	show,
	target,
}: {
	/** Buttons before "Read a .cfg file". */
	actions?: ReactNode;
	canEdit: boolean;
	hint: string;
	onChange: (part: ConfigPart) => void;
	part: ConfigPart;
	show: PartShow;
	/** What the page edits, in words: "this game mode". */
	target: string;
}) {
	const [importing, setImporting] = useState(false);
	const own: ConfigPart = { plugins: part.plugins, settings: part.settings };
	return (
		<Panel aria-label={TITLES[show]} className="space-y-4">
			<PanelTitle
				actions={
					canEdit ? (
						<>
							{actions}
							<Button
								onClick={() => setImporting(true)}
								size="sm"
								variant="outline"
							>
								<FileInputIcon data-icon="inline-start" />
								Read a .cfg file
							</Button>
						</>
					) : null
				}
				hint={hint}
				title={TITLES[show]}
			/>
			{show === "settings" ? null : (
				<PluginList canEdit={canEdit} onChange={onChange} part={own} />
			)}
			{show === "plugins" ? null : (
				<SettingList canEdit={canEdit} onChange={onChange} part={own} />
			)}
			<ImportCfgDialog
				onAdd={(add) => onChange(addPart(own, add))}
				onOpenChange={setImporting}
				open={importing}
				show={show}
				target={target}
			/>
		</Panel>
	);
}
