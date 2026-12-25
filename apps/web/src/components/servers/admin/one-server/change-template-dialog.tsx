"use client";

import type {
	ServerTemplateList,
	TemplateServer,
} from "@hype/contracts/staff-server-templates";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { RadioGroup, RadioGroupItem } from "@hype/ui/components/radio-group";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useId, useState } from "react";

import { ConfirmButton } from "@/components/core/confirm-button";

import { missionPoolListQuery } from "../mission-pools/mission-queries";
import { LoadError, SkeletonRows } from "../staff-list-parts";
import {
	assignmentFor,
	type TemplateChange,
	templateChanges,
	templateContentLine,
} from "../templates/template-assign";
import { assignText } from "../templates/template-draft";
import {
	templateListQuery,
	templateQuery,
} from "../templates/template-queries";
import { useAssignServers } from "../templates/use-assign-servers";

/** The value of "No template" in the list: template ids are never this. */
const NO_TEMPLATE = "none";

/** What the picked template changes on the server; null while it loads. */
function useTemplateChanges(
	list: ServerTemplateList,
	server: TemplateServer,
	picked: string
) {
	const changed = picked !== (server.templateId ?? NO_TEMPLATE);
	const nextId = picked === NO_TEMPLATE ? null : picked;
	const from = useQuery({
		...templateQuery(server.templateId ?? ""),
		enabled: changed && server.templateId !== null,
	});
	const to = useQuery({
		...templateQuery(nextId ?? ""),
		enabled: changed && nextId !== null,
	});
	const missions = useQuery({ ...missionPoolListQuery, enabled: changed });
	const needed = [
		...(server.templateId ? [from] : []),
		...(nextId ? [to] : []),
		missions,
	];
	const ready = changed && needed.every((query) => query.data !== undefined);
	return {
		changed,
		changes: ready
			? templateChanges({
					from: server.templateId ? (from.data ?? null) : null,
					list,
					missionPools: missions.data?.items ?? [],
					serverId: server.id,
					to: nextId ? (to.data ?? null) : null,
				})
			: null,
		error: needed.find((query) => query.data === undefined && query.error)
			?.error,
		retry: () => {
			for (const query of needed) {
				if (query.data === undefined) {
					query.refetch();
				}
			}
		},
	};
}

function Changes({ changes }: { changes: TemplateChange[] }) {
	return changes.length > 0 ? (
		<dl className="space-y-1.5 text-sm">
			{changes.map(({ label, text }) => (
				<div key={label}>
					<dt className="font-medium text-xs">{label}</dt>
					<dd className="break-words text-muted-foreground text-xs">{text}</dd>
				</div>
			))}
		</dl>
	) : (
		<p className="text-muted-foreground text-xs">
			Nothing the server runs differs from now.
		</p>
	);
}

function Choice({
	children,
	id,
	line,
	name,
	value,
}: {
	/** What changes on the server, below the picked one. */
	children?: ReactNode;
	id: string;
	line: string;
	name: string;
	value: string;
}) {
	return (
		<div className="rounded-xl bg-tint px-3.5 py-3 has-data-checked:bg-tint-strong">
			<label className="flex cursor-pointer gap-3" htmlFor={id}>
				<RadioGroupItem className="mt-0.5" id={id} value={value} />
				<span className="min-w-0">
					<span className="block break-words font-medium text-sm">{name}</span>
					<span className="block break-words text-muted-foreground text-xs">
						{line}
					</span>
				</span>
			</label>
			{children ? (
				<div aria-live="polite" className="mt-2.5 pl-7" role="status">
					{children}
				</div>
			) : null}
		</div>
	);
}

function ChangeTemplateForm({
	list,
	onClose,
	server,
}: {
	list: ServerTemplateList;
	onClose: () => void;
	server: TemplateServer;
}) {
	const id = useId();
	const queryClient = useQueryClient();
	const [picked, setPicked] = useState(server.templateId ?? NO_TEMPLATE);
	const { changed, changes, error, retry } = useTemplateChanges(
		list,
		server,
		picked
	);
	const next = list.items.find((item) => item.id === picked);
	const assign = useAssignServers({
		// Read again right before the save, which holds every server of the
		// template: one that was added meanwhile must not fall off.
		assignment: async () => {
			const fresh = await queryClient.fetchQuery({
				...templateListQuery,
				staleTime: 0,
			});
			const now = fresh.servers.find((s) => s.id === server.id);
			const assignment = assignmentFor(fresh, server.id, next?.id ?? null);
			if (!assignment || now?.templateId !== server.templateId) {
				throw new Error(
					"The template of this server was changed meanwhile. Look at it again and pick once more."
				);
			}
			return assignment;
		},
		leaves: server.templateId,
		onSaved: onClose,
		saved: next ? `${next.name} picked` : "Template taken off",
	});
	const options = [
		...list.items.map((item) => ({
			line: templateContentLine(item, list),
			name: item.name,
			value: item.id,
		})),
		{
			line: "All servers and its own exceptions, and its own map rotation.",
			name: "No template",
			value: NO_TEMPLATE,
		},
	];
	let detail: ReactNode = null;
	if (changes) {
		detail = <Changes changes={changes} />;
	} else if (error) {
		detail = (
			<LoadError
				error={error}
				onRetry={retry}
				title="Could not load what changes"
			/>
		);
	} else if (changed) {
		detail = <SkeletonRows className="h-8 rounded-lg" count={2} />;
	}
	return (
		<>
			<RadioGroup
				aria-label="Template"
				disabled={assign.isPending}
				onValueChange={(value) => setPicked(String(value))}
				value={picked}
			>
				{options.map((option) => (
					<Choice
						id={`${id}-${option.value}`}
						key={option.value}
						line={option.line}
						name={
							option.value === (server.templateId ?? NO_TEMPLATE)
								? `${option.name} (now)`
								: option.name
						}
						value={option.value}
					>
						{option.value === picked ? detail : null}
					</Choice>
				))}
			</RadioGroup>
			<DialogFooter>
				<Button onClick={onClose} variant="outline">
					Cancel
				</Button>
				<ConfirmButton
					body={changes ? <Changes changes={changes} /> : null}
					busy={assign.isPending}
					confirmLabel="Save template"
					description={assignText(
						next ? 1 : 0,
						next && server.templateId ? 1 : 0,
						next ? 0 : 1
					)}
					disabled={changes === null}
					onConfirm={() => assign.mutate()}
					size="default"
					title={
						next
							? `Put ${server.name} on ${next.name}?`
							: `Take ${server.name} off its template?`
					}
					variant="default"
				>
					Save template
				</ConfirmButton>
			</DialogFooter>
		</>
	);
}

/**
 * Picks the template of one server on its own page. It is the save of the
 * template's Servers tab, for this server only.
 */
export function ChangeTemplateDialog({
	list,
	onOpenChange,
	open,
	server,
}: {
	list: ServerTemplateList;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	server: TemplateServer;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>
						{server.templateId ? "Change template" : "Pick a template"}
					</DialogTitle>
					<DialogDescription>
						Pick one to see what changes on {server.name}. Its exceptions stay
						and still win over the template.
					</DialogDescription>
				</DialogHeader>
				<ChangeTemplateForm
					list={list}
					onClose={() => onOpenChange(false)}
					server={server}
				/>
			</DialogContent>
		</Dialog>
	);
}
