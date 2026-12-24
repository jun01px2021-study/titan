"use client";

import {
	ASSIST_PATH,
	ASSIST_PER_HOUR,
	ASSIST_PROMPT_MAX,
	ASSIST_PROMPT_MIN,
	type AssistFill,
	type AssistRequest,
	type AssistStatus,
} from "@hype/contracts/workshop-assist";
import type {
	DesignerKind,
	DesignerKindId,
} from "@hype/contracts/workshop-designer";
import { Button } from "@hype/ui/components/button";
import { Label } from "@hype/ui/components/label";
import { PopoverTitle } from "@hype/ui/components/popover";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { SheetBody, SheetFooter } from "@hype/ui/components/sheet-parts";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQuery } from "@tanstack/react-query";
import { SparklesIcon, Undo2Icon } from "lucide-react";
import {
	type FormEvent,
	type ReactNode,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";

import { TOUCH_ROW } from "@/components/mvm/touch";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useMe } from "@/hooks/use-me";
import { announce } from "@/lib/a11y";
import { ApiError, api, errorMessage } from "@/lib/api-client";

import { ASSIST_HELP, filledParts, fillPatch, undoPatch } from "./assist-apply";
import type { DesignPatch, DesignState } from "./designer-state";

const NAME = "Write it for me";
const MINUTE_MS = 60_000;

/** The server's own words, with the wait for a player's own limit. */
function problemText(error: unknown): string {
	if (error instanceof ApiError && error.code === "RATE_LIMITED") {
		const minutes = Math.ceil((error.retryAfterMs ?? 0) / MINUTE_MS);
		return `You used your ${ASSIST_PER_HOUR} tries for this hour. ${
			minutes > 0 ? `Try again in ${minutes} min.` : "Try again later."
		}`;
	}
	return errorMessage(error);
}

function ProblemLine({ text }: { text: string | null }) {
	return text ? (
		<p className="text-destructive text-sm" role="alert">
			{text}
		</p>
	) : null;
}

/** What the last answer changed, to say it and to take it back. */
interface Filled {
	kindId: DesignerKindId;
	parts: string;
	undo: () => void;
}

interface WriteForMeProps {
	/** The panel's heading; the button stands beside it. */
	children: ReactNode;
	description: string;
	kind: DesignerKind;
	onDescription: (text: string) => void;
	state: DesignState;
	update: (patch: DesignPatch) => void;
}

/**
 * "Write it for me" (#1176): a short idea fills the open draft. Nothing is
 * saved or submitted, and Undo puts back what was there. While the server has
 * no model set there is only the heading.
 */
export function WriteForMe({
	children,
	description,
	kind,
	onDescription,
	state,
	update,
}: WriteForMeProps) {
	const { data: me } = useMe();
	const enabled = useQuery({
		queryFn: () => api.get<AssistStatus>(ASSIST_PATH),
		queryKey: ["workshop", "assist-status"],
		retry: false,
		staleTime: 5 * MINUTE_MS,
	}).data?.enabled;
	const [open, setOpen] = useState(false);
	const [prompt, setPrompt] = useState("");
	const [filled, setFilled] = useState<Filled | null>(null);
	const ids = { form: useId(), prompt: useId() };
	// The draft as it is when the answer arrives, not when it was asked for.
	const latest = useRef({ description, kind, state });
	useEffect(() => {
		latest.current = { description, kind, state };
	});

	const apply = (fill: AssistFill) => {
		const before = latest.current;
		const patch = fillPatch(before.state, before.kind, fill);
		const parts = filledParts(before.kind, fill);
		update(patch);
		if (fill.description) {
			onDescription(fill.description);
		}
		setFilled({
			kindId: before.kind.id,
			parts,
			undo: () => {
				update(undoPatch(before.state, patch, before.kind.id));
				if (fill.description) {
					onDescription(before.description);
				}
				setFilled(null);
				announce("Your draft is back as it was.");
			},
		});
		setOpen(false);
		announce(`Filled in: ${parts}.`);
	};
	const ask = useMutation({
		mutationFn: async (body: AssistRequest) => {
			const fill = await api.post<AssistFill>(ASSIST_PATH, body);
			if (latest.current.kind.id !== body.kind) {
				throw new Error(
					"You opened another kind of item, so nothing was filled in."
				);
			}
			return fill;
		},
		onSuccess: apply,
	});

	if (!enabled) {
		return children;
	}
	const help = ASSIST_HELP[kind.needs];
	const problem = ask.error ? problemText(ask.error) : null;
	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!ask.isPending) {
			ask.mutate({ kind: kind.id, prompt: prompt.trim() });
		}
	};
	const form = me ? (
		<form className="grid gap-2" id={ids.form} onSubmit={submit}>
			<Label htmlFor={ids.prompt}>Your idea</Label>
			<Textarea
				className="max-h-40"
				id={ids.prompt}
				maxLength={ASSIST_PROMPT_MAX}
				onChange={(event) => setPrompt(event.target.value)}
				placeholder={help.example}
				value={prompt}
			/>
			<p className="text-muted-foreground text-xs">
				An AI service gets your idea and fills in {help.fills}. That replaces
				what is there, and you can undo it. Nothing is submitted.
			</p>
			<ProblemLine text={problem} />
		</form>
	) : (
		<div className="grid justify-items-start gap-3">
			<p className="text-muted-foreground text-sm">
				Sign in, type an idea, and the draft is filled in for you.
			</p>
			<SteamSignInButton label="Sign in with Steam" size="default" />
		</div>
	);
	const button = me ? (
		<Button
			busy={ask.isPending}
			className={TOUCH_ROW}
			disabled={prompt.trim().length < ASSIST_PROMPT_MIN}
			form={ids.form}
			type="submit"
		>
			Fill it in
		</Button>
	) : null;

	return (
		<div className="space-y-2">
			<div className="flex flex-wrap items-center justify-between gap-2">
				{children}
				<PopoverSheet
					align="end"
					className="w-88 max-w-[calc(100vw-1.5rem)] gap-3 p-4"
					label={
						<>
							<SparklesIcon aria-hidden />
							{NAME}
						</>
					}
					onOpenChange={(next) => {
						// An old problem is not about the next try.
						if (next && !ask.isPending) {
							ask.reset();
						}
						setOpen(next);
					}}
					open={open}
					title={NAME}
					trigger={
						<Button className={TOUCH_ROW} size="sm" variant="secondary" />
					}
				>
					{(sheet) =>
						sheet ? (
							<>
								<SheetBody className="px-4 pb-3">{form}</SheetBody>
								{button ? (
									<SheetFooter className="grid px-4">{button}</SheetFooter>
								) : null}
							</>
						) : (
							<>
								<PopoverTitle className="font-semibold">{NAME}</PopoverTitle>
								{form}
								{button}
							</>
						)
					}
				</PopoverSheet>
			</div>
			<ProblemLine text={open ? null : problem} />
			{filled?.kindId === kind.id ? (
				<p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm">
					Filled in: {filled.parts}. Check it before you submit.
					<Button
						className={TOUCH_ROW}
						onClick={filled.undo}
						size="sm"
						variant="ghost"
					>
						<Undo2Icon aria-hidden />
						Undo
					</Button>
				</p>
			) : null}
		</div>
	);
}
