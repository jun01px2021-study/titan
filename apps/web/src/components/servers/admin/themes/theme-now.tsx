"use client";

import {
	type ServerThemeAsked,
	type ServerThemeState,
	THEME_AUTO,
} from "@hype/contracts/staff-server-themes";
import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { answerText, askedText, savedChoices, themeWhy } from "./theme-model";
import { ThemePicture } from "./theme-picture";
import { type useChooseTheme, useThemePresets } from "./theme-queries";

type Choose = ReturnType<typeof useChooseTheme>;

function askedState({ answer, waiting }: ServerThemeAsked): string {
	if (answer) {
		return answerText(answer);
	}
	return waiting
		? "Waiting for the server's answer."
		: "The server has not answered. It takes this when it runs again.";
}

/** The last choice staff sent, and what the server said. */
function LastChoice({ asked }: { asked: ServerThemeAsked }) {
	const { titleOf } = useThemePresets();
	return (
		<div
			aria-live="polite"
			className="rounded-xl bg-tint px-3.5 py-3 text-sm"
			role="status"
		>
			<p className="flex items-center gap-2 font-medium">
				{asked.waiting ? <Spinner className="size-4" /> : null}
				Last sent: {askedText(asked, titleOf)}
			</p>
			<p className="break-words text-muted-foreground">{askedState(asked)}</p>
			<StaffTime className="mt-1 text-muted-foreground" date={asked.at} />
		</div>
	);
}

/** Which theme is on, why, and every choice that is saved on the server. */
export function ThemeNow({
	canAdmin,
	choose,
	state,
}: {
	canAdmin: boolean;
	choose: Choose;
	state: ServerThemeState;
}) {
	const { titleOf } = useThemePresets();
	const saved = savedChoices(state);
	const takingBack =
		choose.isPending && choose.variables.theme === THEME_AUTO
			? choose.variables.where
			: null;
	return (
		<Panel aria-label="On now" className="space-y-4">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center">
				<ThemePicture className="w-full sm:w-56" name={state.theme} />
				<div className="min-w-0 space-y-1">
					<p className="text-muted-foreground text-sm">On {state.map} now</p>
					<h2 className="font-semibold text-xl">{titleOf(state.theme)}</h2>
					<p className="text-sm">{themeWhy(state)}</p>
					<div className="flex gap-1.5 text-muted-foreground text-sm">
						Reported <StaffTime date={state.reportedAt} />
					</div>
				</div>
			</div>
			{saved.length > 0 ? (
				<div>
					<PanelTitle
						hint="The first one that fits the map counts."
						title="Chosen on this server"
					/>
					<ul className="mt-2 space-y-2">
						{saved.map(({ hint, label, theme, where }) => (
							<li
								className="flex items-center gap-3 rounded-xl bg-tint px-3.5 py-2.5"
								key={label}
							>
								<div className="min-w-0 flex-1 text-sm">
									<p className="font-medium">{titleOf(theme)}</p>
									<p className="text-muted-foreground">{label}</p>
									{hint && canAdmin ? (
										<p className="text-muted-foreground text-xs">{hint}</p>
									) : null}
								</div>
								{canAdmin && where ? (
									<Button
										aria-label={`Take back ${titleOf(theme)}: ${label}`}
										busy={takingBack === where}
										disabled={choose.isPending}
										onClick={() =>
											choose.mutate({
												map: state.map,
												theme: THEME_AUTO,
												where,
											})
										}
										size="sm"
										variant="outline"
									>
										Take back
									</Button>
								) : null}
							</li>
						))}
					</ul>
				</div>
			) : null}
			{state.asked ? <LastChoice asked={state.asked} /> : null}
		</Panel>
	);
}
