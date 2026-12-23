"use client";

import type {
	ConfigServer,
	ServerConfig,
	ServerConfigList,
} from "@hype/contracts/staff-server-configs";
import { Checkbox } from "@hype/ui/components/checkbox";
import { Spinner } from "@hype/ui/components/spinner";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";
import { api, errorMessage } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { ServerPlaceName } from "../server-place-name";
import { CONFIGS_API, useKeepConfig } from "./config-queries";

function ServerRow({
	server,
	others,
	checked,
	canEdit,
	onCheck,
}: {
	server: ConfigServer;
	/** Names of the other packs it uses. */
	others: string[];
	checked: boolean;
	canEdit: boolean;
	onCheck: (on: boolean) => void;
}) {
	const id = useId();
	return (
		<li className="flex items-start gap-3 py-2.5">
			<Checkbox
				checked={checked}
				className="mt-0.5"
				disabled={!canEdit}
				id={id}
				onCheckedChange={onCheck}
			/>
			<div className="min-w-0 flex-1 space-y-0.5">
				<label className="block text-sm" htmlFor={id}>
					<ServerPlaceName
						note={server.enabled ? null : "switched off"}
						place={server}
					/>
				</label>
				<p className="text-muted-foreground text-xs">
					{others.length > 0
						? `Also uses ${others.join(", ")}`
						: "Uses no other pack"}
				</p>
			</div>
		</li>
	);
}

function changeText(on: number, off: number): string {
	const s = (n: number) => (n === 1 ? "s" : "");
	const parts = [
		on > 0 ? `${countLabel(on, "server")} start${s(on)} using it` : "",
		off > 0 ? `${countLabel(off, "server")} stop${s(off)} using it` : "",
	].filter(Boolean);
	return `${parts.join(" and ")}. Nothing is sent to a game server from here.`;
}

/** Which servers use this pack. Saved on its own, apart from the settings. */
export function PackServersPanel({
	canEdit,
	list,
	pack,
}: {
	canEdit: boolean;
	list: ServerConfigList;
	pack: ServerConfig;
}) {
	const keep = useKeepConfig();
	/** What was ticked or cleared here and is not saved yet. */
	const [ticked, setTicked] = useState<Record<string, boolean>>({});
	const { servers } = list;
	const packs = list.items.filter(
		(item) => item.kind === "pack" && item.key !== pack.key
	);
	const uses = (server: ConfigServer) => pack.serverIds.includes(server.id);
	const isOn = (server: ConfigServer) => ticked[server.id] ?? uses(server);
	const turnedOn = servers.filter((s) => isOn(s) && !uses(s));
	const turnedOff = servers.filter((s) => !isOn(s) && uses(s));
	const assign = useMutation({
		mutationFn: () =>
			api.put<ServerConfig>(`${CONFIGS_API}/${pack.key}/servers`, {
				serverIds: servers.filter(isOn).map((server) => server.id),
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not save the servers")),
		onSuccess: async (saved) => {
			await keep(saved);
			setTicked({});
			toast.success("Servers saved");
		},
	});
	return (
		<Panel aria-label="Servers">
			<PanelTitle
				hint="A server can use several packs, each for its own maps."
				title="Servers"
			/>
			{servers.length > 0 ? (
				<ul className="mt-2">
					{servers.map((server) => (
						<ServerRow
							canEdit={canEdit && !assign.isPending}
							checked={isOn(server)}
							key={server.id}
							onCheck={(on) =>
								setTicked((old) => ({ ...old, [server.id]: on }))
							}
							others={packs
								.filter((p) => p.serverIds.includes(server.id))
								.map((p) => p.name)}
							server={server}
						/>
					))}
				</ul>
			) : (
				<p className="mt-3 text-muted-foreground text-sm">
					No game servers are registered.
				</p>
			)}
			{canEdit && servers.length > 0 ? (
				<ConfirmButton
					busy={assign.isPending}
					className="mt-3"
					confirmLabel="Save servers"
					description={changeText(turnedOn.length, turnedOff.length)}
					disabled={turnedOn.length + turnedOff.length === 0}
					onConfirm={() => assign.mutate()}
					size="default"
					title={`Change the servers of ${pack.name}?`}
					variant="secondary"
				>
					{assign.isPending ? <Spinner /> : null}
					Save servers
				</ConfirmButton>
			) : null}
		</Panel>
	);
}
