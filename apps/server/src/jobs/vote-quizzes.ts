// Work package: workshop. The quizzes of votes that ended (#394).
import { payVoteQuizzes } from "../services/workshop/vote-quiz-settle";
import { defineJob } from "./types";

/**
 * End the quiz of every vote that is over and pay who picked the correct
 * answer. The delayed job queue runs it at each quiz's `endsAt`
 * (jobs/stream/arm-rules.ts); the schedule is the backstop. A paid voter is
 * marked on their ballot → idempotent.
 */
export const payVoteQuizzesJob = defineJob({
	name: "pay-vote-quizzes",
	async run(ctx) {
		const result = await payVoteQuizzes(new Date());
		if (result.settled > 0) {
			ctx.log("ended quiz votes", { ...result });
		}
		if (result.failed.length > 0) {
			await ctx.alert(
				"vote-quizzes-failed",
				`${result.failed.length} rewards of quiz votes could not be paid. The next run tries them again.`,
				{ failed: result.failed.slice(0, 20) }
			);
		}
		return { ...result };
	},
	schedule: "*/5 * * * *",
	timeoutMs: 20 * 60_000,
});
