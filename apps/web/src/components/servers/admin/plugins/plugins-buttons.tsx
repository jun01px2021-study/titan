"use client";

import { Button } from "@hype/ui/components/button";
import { ArrowLeftIcon, PackageOpenIcon } from "lucide-react";
import Link from "next/link";

import { UPLOADS_HREF } from "../plugin-uploads/upload-queries";
import { PLUGINS_HREF } from "./plugin-queries";

/** Back to the list of servers with their plugins. */
export function AllServersButton() {
	return (
		<Button
			nativeButton={false}
			render={<Link href={PLUGINS_HREF} />}
			variant="outline"
		>
			<ArrowLeftIcon data-icon="inline-start" />
			All servers
		</Button>
	);
}

/** To the plugins admins uploaded. */
export function UploadedPluginsButton() {
	return (
		<Button
			nativeButton={false}
			render={<Link href={UPLOADS_HREF} />}
			variant="outline"
		>
			<PackageOpenIcon data-icon="inline-start" />
			Uploaded plugins
		</Button>
	);
}
