"use client";

import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { TerminalIcon } from "lucide-react";
import Link from "next/link";

import { consoleHref, consoleServersQuery } from "./console-queries";

/** To the live console of a server; nothing for staff who may not read it. */
export function ConsoleLink({ id }: { id: string }) {
	const { data } = useQuery(consoleServersQuery);
	const server = data?.servers.find((s) => s.id === id);
	return server ? (
		<Button
			nativeButton={false}
			render={<Link href={consoleHref(server)} />}
			variant="outline"
		>
			<TerminalIcon data-icon="inline-start" />
			Live console
		</Button>
	) : null;
}
