// Players hire each other as targets on the Idle server (#1758). Mounted at
// /api/hire by ./index.ts. The same rules answer the game (`!farmmarket`).
//
//   GET    /                 public   open offers and the fee
//   GET    /mine             user     my offer, questions, job and last jobs
//   POST   /offer            user     put my offer up, or change it
//   DELETE /offer            user     take it down
//   POST   /ask              user     take an offer for some minutes
//   POST   /jobs/:id/answer  user     yes (the gems are held) or no
//   POST   /jobs/:id/end     user     take a question back, or end the job
//   /admin/*                 mod      every job, end one, the fee
import {
	hireAnswerInputSchema,
	hireAskInputSchema,
	hireBoardSchema,
	hireJobIdParamSchema,
	hireJobResultSchema,
	hireMineSchema,
	hireOfferInputSchema,
	hireOfferResultSchema,
} from "@hype/contracts/hire";
import { Hono } from "hono";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { answerJob, askForJob } from "../services/hire/deal";
import { HIRE_ERRORS as E } from "../services/hire/errors";
import { closeOffer, saveOffer } from "../services/hire/offers";
import { hireBoard, myHire } from "../services/hire/read";
import { offerViews, oneJobView } from "../services/hire/view";
import { endJob } from "../services/hire/work";
import { hireAdminRoutes } from "./hire/admin";

const TAGS = ["hire"];

const offerLimit = rateLimit({
	key: "hire.offer",
	max: 30,
	windowMs: 10 * 60 * 1000,
});
const askLimit = rateLimit({
	key: "hire.ask",
	max: 20,
	windowMs: 10 * 60 * 1000,
});
const jobLimit = rateLimit({
	key: "hire.job",
	max: 60,
	windowMs: 10 * 60 * 1000,
});

export const hireRoutes = new Hono<AppEnv>()
	.route("/admin", hireAdminRoutes)
	.get(
		"/",
		describe({
			response: hireBoardSchema,
			summary: "Offers to stand as a target or to hire one, and the fee",
			tags: TAGS,
		}),
		async (c) => c.json(await hireBoard(c.get("user")?.id ?? null))
	)
	.get(
		"/mine",
		describe({
			response: hireMineSchema,
			summary: "My hire offer, open questions, running job and last jobs",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await myHire(currentUser(c).id))
	)
	.post(
		"/offer",
		describe({
			errors: [E.invalid, E.notAllowed],
			response: hireOfferResultSchema,
			summary: "Put up my hire offer, or change it",
			tags: TAGS,
		}),
		requireUser,
		offerLimit,
		idempotent(),
		validate("json", hireOfferInputSchema),
		async (c) => {
			const offer = await saveOffer(currentUser(c).id, c.req.valid("json"), {
				now: new Date(),
			});
			const [view] = await offerViews([offer]);
			return c.json({ offer: view ?? null });
		}
	)
	.delete(
		"/offer",
		describe({
			response: hireOfferResultSchema,
			summary: "Take my hire offer down",
			tags: TAGS,
		}),
		requireUser,
		offerLimit,
		idempotent(),
		async (c) => {
			await closeOffer(currentUser(c).id, { now: new Date() });
			return c.json({ offer: null });
		}
	)
	.post(
		"/ask",
		describe({
			errors: [
				E.notFound,
				E.offerChanged,
				E.invalid,
				E.notAllowed,
				E.notHere,
				E.busy,
				E.insufficientFunds,
			],
			response: hireJobResultSchema,
			status: 201,
			summary: "Take a hire offer (its owner has 2 minutes to answer)",
			tags: TAGS,
		}),
		requireUser,
		askLimit,
		idempotent(),
		validate("json", hireAskInputSchema),
		async (c) => {
			const job = await askForJob(currentUser(c).id, c.req.valid("json"), {
				now: new Date(),
			});
			return c.json({ job: await oneJobView(job) }, 201);
		}
	)
	.post(
		"/jobs/:id/answer",
		describe({
			errors: [
				E.notFound,
				E.wrongState,
				E.notAllowed,
				E.busy,
				E.insufficientFunds,
			],
			response: hireJobResultSchema,
			summary: "Say yes (the hirer's gems are held) or no to a hire question",
			tags: TAGS,
		}),
		requireUser,
		jobLimit,
		idempotent(),
		validate("param", hireJobIdParamSchema),
		validate("json", hireAnswerInputSchema),
		async (c) => {
			const job = await answerJob(
				currentUser(c).id,
				c.req.valid("param").id,
				c.req.valid("json").accept,
				{ now: new Date() }
			);
			return c.json({ job: await oneJobView(job) });
		}
	)
	.post(
		"/jobs/:id/end",
		describe({
			errors: [E.notFound, E.wrongState],
			response: hireJobResultSchema,
			summary:
				"End my hire job (worked minutes are paid, the rest is refunded) or take my question back",
			tags: TAGS,
		}),
		requireUser,
		jobLimit,
		idempotent(),
		validate("param", hireJobIdParamSchema),
		async (c) => {
			const job = await endJob(currentUser(c).id, c.req.valid("param").id, {
				now: new Date(),
			});
			return c.json({ job: await oneJobView(job) });
		}
	);
