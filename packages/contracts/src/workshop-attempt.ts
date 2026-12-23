/**
 * One attempt to submit one thing to the workshop. `POST
 * /api/workshop/submissions` takes `attemptId` (a UUID the client keeps while
 * it retries, also when the text was corrected in between) and saves an
 * attempt once: a second submission of it is refused with 409
 * `ALREADY_SUBMITTED`, and `details.id` is the submission it made.
 */
export const WORKSHOP_ALREADY_SUBMITTED = "ALREADY_SUBMITTED";

/** `error.details` of `ALREADY_SUBMITTED`. */
export interface AlreadySubmittedDetails {
	/** The submission the attempt made. */
	id: string;
}
