"use client";

import { isPoolMap, POOL_MAP_HINT } from "@hype/contracts/staff-map-pools";
import {
	CONFIG_LEVEL_LABELS,
	type ResolvedValue,
} from "@hype/contracts/staff-server-configs";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { countLabel } from "@/lib/format";

import { configHref, templateHref } from "../server-links";
import { LoadError, SkeletonRows } from "../staff-list-parts";
import { configResultQuery } from "./config-queries";

function Values({ title, values }: { title: string; values: ResolvedValue[] }) {
	return (
		<div className="space-y-1">
			<h3 className="font-medium text-sm">
				{title}{" "}
				<span className="font-normal text-muted-foreground">
					{countLabel(
						values.length,
						title === "Plugins" ? "plugin" : "setting"
					)}
				</span>
			</h3>
			{values.length > 0 ? (
				<ul className="rounded-lg bg-tint px-3 py-1">
					{values.map((value) => (
						<li
							className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5 text-sm"
							key={value.name}
						>
							<span className="min-w-0 basis-full break-all font-mono sm:basis-56">
								{value.name}
							</span>
							<span className="min-w-0 flex-1 break-all font-mono">
								{value.value || '""'}
								{value.replaced.length > 0 ? (
									<span className="ml-2 text-muted-foreground text-xs">
										was{" "}
										{value.replaced
											.map(
												(r) =>
													`${r.value || '""'} (${CONFIG_LEVEL_LABELS[r.from]})`
											)
											.join(", ")}
									</span>
								) : null}
							</span>
							<StatusPill tone={value.from === "all" ? "neutral" : "accent"}>
								{CONFIG_LEVEL_LABELS[value.from]}
							</StatusPill>
						</li>
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">None.</p>
			)}
		</div>
	);
}

function Result({ server, map }: { server: string; map: string }) {
	const result = useQuery(configResultQuery(server, map));
	if (!result.data) {
		return result.error ? (
			<LoadError
				error={result.error}
				onRetry={() => result.refetch()}
				title="Could not work out the result"
			/>
		) : (
			<SkeletonRows className="h-10 rounded-lg" count={3} />
		);
	}
	const { pack, plugins, settings, template } = result.data;
	return (
		<div className="space-y-4">
			<p className="text-muted-foreground text-sm">
				{pack ? (
					<>
						Game mode for {map}:{" "}
						<Link
							className="text-foreground underline-offset-4 hover:underline"
							href={configHref(pack.key)}
						>
							{pack.name}
						</Link>
					</>
				) : (
					`No game mode of this server is for ${map}.`
				)}
			</p>
			{template ? (
				<p className="text-muted-foreground text-sm">
					On the template{" "}
					<Link
						className="text-foreground underline-offset-4 hover:underline"
						href={templateHref(template.id)}
					>
						{template.name}
					</Link>
					.
				</p>
			) : null}
			<Values title="Plugins" values={plugins} />
			<Values title="Settings" values={settings} />
		</div>
	);
}

/** What a server would run on a map, and the level each value comes from. */
export function ConfigResultPanel({ server }: { server: string }) {
	const [map, setMap] = useState("");
	const [shown, setShown] = useState<string | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	const submit = (e: FormEvent) => {
		e.preventDefault();
		const name = map.trim();
		if (!isPoolMap(name)) {
			setProblem(`${POOL_MAP_HINT}.`);
			return;
		}
		setProblem(null);
		setShown(name);
	};
	return (
		<Panel aria-label="What it runs on a map" className="space-y-4">
			<PanelTitle
				hint="Type a map to see the plugins and settings the server has there, and where each one is set."
				title="What it runs on a map"
			/>
			<form className="flex flex-col gap-2 sm:flex-row" onSubmit={submit}>
				<label className="sr-only" htmlFor="result-map">
					Map
				</label>
				<Input
					autoComplete="off"
					className="font-mono"
					id="result-map"
					onChange={(e) => {
						setMap(e.target.value);
						setProblem(null);
					}}
					placeholder="vsh_military_area"
					spellCheck={false}
					value={map}
				/>
				<Button disabled={!map.trim()} type="submit">
					<SearchIcon data-icon="inline-start" />
					Show
				</Button>
			</form>
			{problem ? (
				<p className="text-sm text-warning" role="alert">
					{problem}
				</p>
			) : null}
			{shown ? <Result map={shown} server={server} /> : null}
		</Panel>
	);
}
