/// <reference types="bun" />
// The step list of a job (#1756): every state is said in words, the line
// joins the steps, and only a step that finishes on the open page is animated.
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import {
	finishedSince,
	type JobStepState,
	JobSteps,
	type JobStepView,
} from "./job-steps";

const LABELS: Record<JobStepState, string> = {
	done: "Done",
	failed: "Failed",
	pending: "Not started",
	running: "Running",
	skipped: "Not needed",
	waiting: "Waiting",
};
const STATES = Object.keys(LABELS) as JobStepState[];

const step = (state: JobStepState): JobStepView => ({
	id: state,
	label: `Step ${state}`,
	state,
	stateLabel: LABELS[state],
});

describe("the steps of a job", () => {
	test("screen readers hear the state of every step", () => {
		const html = renderToStaticMarkup(<JobSteps steps={STATES.map(step)} />);
		for (const state of STATES) {
			expect(html).toContain(
				`<span class="sr-only">${LABELS[state]}: </span>Step ${state}`
			);
		}
	});

	test("a line joins the steps, none after the last", () => {
		const html = renderToStaticMarkup(<JobSteps steps={STATES.map(step)} />);
		expect(html.split('data-slot="job-step-line"')).toHaveLength(STATES.length);
	});

	test("the reason and what to do about it stand together", () => {
		const html = renderToStaticMarkup(
			<JobSteps
				steps={[
					{
						...step("failed"),
						action: <button type="button">Retry</button>,
						detail: "The file host did not answer.",
					},
				]}
			/>
		);
		expect(html).toContain("The file host did not answer.");
		expect(html).toContain("Retry");
	});

	test("steps done before the page opened stand still", () => {
		const html = renderToStaticMarkup(<JobSteps steps={[step("done")]} />);
		expect(html).not.toContain("job-step-finished");
	});

	test("a step that finishes is animated, and forgotten when it runs again", () => {
		const running = [{ id: "a", state: "running" as const }];
		const done = [{ id: "a", state: "done" as const }];
		expect(finishedSince(running, done, [])).toEqual(["a"]);
		expect(finishedSince(done, done, ["a"])).toEqual(["a"]);
		expect(finishedSince(done, done, [])).toEqual([]);
		expect(finishedSince(done, running, ["a"])).toEqual([]);
	});
});
