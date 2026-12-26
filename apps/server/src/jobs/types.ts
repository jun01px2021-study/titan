/**
 * What started a run: its backstop schedule, POST /api/jobs/:name/run, the
 * delayed job queue (a record's due time or an event trigger, ./live.ts), or
 * the scheduler starting (`Job.runOnStart`).
 */
export type JobTrigger = "cron" | "manual" | "queue" | "start";

export interface JobContext {
	/**
	 * Something needs staff: logged at warn level (`action: "job.alert"`) and
	 * posted in the staff tickets channel, at most once a day per job and
	 * `kind` across replicas, and to JOBS_ALERT_WEBHOOK_URL when it is set,
	 * once an hour (jobs/alert.ts). `kind`: lower-case kebab.
	 */
	alert: (
		kind: string,
		message: string,
		data?: Record<string, unknown>
	) => Promise<void>;
	log: (message: string, data?: Record<string, unknown>) => void;
	name: string;
	/** Aborted when the lock timeout elapses: check it in long loops. */
	signal: AbortSignal;
	startedAt: Date;
	trigger: JobTrigger;
}

export interface Job {
	/** Unique, kebab-case. Also the URL segment for POST /api/jobs/:name/run. */
	name: string;
	/**
	 * Run the slot again when a shutdown (each deploy) cut its run off, instead
	 * of waiting for the next slot (`resumeRuns`, ./runner.ts): for jobs that
	 * run every few hours or more rarely. Only for a job that may stop at any
	 * point and start over: nothing is paid, posted or told a second time.
	 */
	resume?: boolean;
	run: (ctx: JobContext) => Promise<unknown>;
	/**
	 * Also run once when the scheduler starts (each deploy), under the same
	 * lock: for cheap idempotent syncs a deploy should not leave stale until
	 * the next slot.
	 */
	runOnStart?: boolean;
	/**
	 * 5/6-field cron expression, evaluated in UTC. For jobs the queue runs at
	 * exact times this is the slow backstop sweep.
	 */
	schedule: string;
	/** Lock duration / soft timeout. Default 10 minutes. */
	timeoutMs?: number;
}

/** Identity helper for typed job definitions. */
export const defineJob = (job: Job): Job => job;
