import { Credits } from "@/components/core/num";
import type { VoteQuizView } from "./types";

/**
 * The quiz of a vote (#394): that there is a correct answer while the vote is
 * open, then the answer and whether the player had it right. The API sends
 * neither before the vote is over.
 */
export function VoteQuiz({ quiz }: { quiz: VoteQuizView | null }) {
	if (!quiz) {
		return null;
	}
	return (
		<section className="space-y-3">
			<h2 className="font-medium text-sm">Quiz</h2>
			<div className="space-y-1 rounded-lg bg-tint p-4 text-sm">
				{quiz.answer ? (
					<>
						<p className="break-words">
							Correct answer:{" "}
							<span className="font-semibold">{quiz.answer.text}</span>
						</p>
						<OwnAnswer quiz={quiz} />
					</>
				) : (
					<>
						<p>
							One option is the correct answer. It shows here after the end.
						</p>
						{quiz.reward > 0 ? (
							<p className="text-muted-foreground">
								Everyone who picks it gets <Credits cents={quiz.reward} />.
							</p>
						) : null}
					</>
				)}
			</div>
		</section>
	);
}

/** Nothing for who did not vote. */
function OwnAnswer({ quiz }: { quiz: VoteQuizView }) {
	if (quiz.right === null) {
		return null;
	}
	if (!quiz.right) {
		return <p className="text-muted-foreground">You did not have it right.</p>;
	}
	return (
		<p className="text-success">
			You had it right.
			{quiz.paid ? (
				<>
					{" "}
					You got <Credits cents={quiz.paid} />.
				</>
			) : null}
			{quiz.paid === null && quiz.reward > 0
				? " Your reward comes in a few minutes."
				: null}
		</p>
	);
}
