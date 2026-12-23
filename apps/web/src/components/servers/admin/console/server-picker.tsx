"use client";

import {
	CONSOLE_SERVERS_MAX,
	type ConsoleServer,
} from "@hype/contracts/server-console";
import { Button } from "@hype/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import { ServerIcon } from "lucide-react";

import { Flag } from "@/components/core/flag";

/** Adds other servers to the feed of this page's own one. */
export function ServerPicker({
	main,
	onChange,
	others,
	servers,
}: {
	main: ConsoleServer;
	onChange: (others: string[]) => void;
	/** Labels of the servers shown besides `main`. */
	others: readonly string[];
	servers: readonly ConsoleServer[];
}) {
	const full = others.length + 1 >= CONSOLE_SERVERS_MAX;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger render={<Button variant="outline" />}>
				<ServerIcon data-icon="inline-start" />
				{others.length === 0 ? "Add servers" : `${others.length + 1} servers`}
			</DropdownMenuTrigger>
			<DropdownMenuContent className="max-h-[50dvh] overflow-y-auto">
				{servers
					.filter((server) => server.id !== main.id)
					.map((server) => {
						const checked = others.includes(server.label);
						return (
							<DropdownMenuCheckboxItem
								checked={checked}
								disabled={full && !checked}
								key={server.id}
								onCheckedChange={(on) =>
									onChange(
										on
											? [...others, server.label]
											: others.filter((label) => label !== server.label)
									)
								}
							>
								<Flag className="h-3 w-4.5" code={server.countryId} />
								<span className="max-w-64 truncate">{server.name}</span>
								{server.online ? null : (
									<span className="text-muted-foreground">Offline</span>
								)}
							</DropdownMenuCheckboxItem>
						);
					})}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
