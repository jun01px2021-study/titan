// The template side of sponsored servers (titantf/titan#1746): the templates
// staff marked with "sponsors can pick this", and a sponsor putting their own
// server on one of them. The panel of the sponsor and their co-admins
// (titantf/titan#672) checks who may do it itself (../sponsored/access).
import type {
	SponsorTemplateList,
	SponsorTemplatePicked,
} from "@hype/contracts/staff-server-templates";
import {
	GameServerModel,
	MapPoolModel,
	type mongoose,
	ServerTemplateModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { HttpError, notFound } from "../../../lib/errors";
import { connectTarget } from "../format";
import { findServerSponsor } from "../sponsored/lookup";
import {
	noteTemplateChange,
	type TemplateDoc,
	templateOfServer,
} from "./lookup";
import type { LogSave } from "./shared";

export const TEMPLATE_NOT_OFFERED = {
	code: "TEMPLATE_NOT_OFFERED",
	description: "Staff do not offer this template to sponsors",
	status: 409,
};

/** What a sponsor may pick, A to Z: names only, never plugins or settings. */
export async function listSponsorTemplates(): Promise<SponsorTemplateList> {
	const docs = await ServerTemplateModel.find({ sponsorPick: true })
		.select("description name poolId")
		.sort({ name: 1 })
		.collation({ locale: "en", strength: 2 })
		.lean<Pick<TemplateDoc, "_id" | "description" | "name" | "poolId">[]>();
	const pools = await MapPoolModel.find({
		_id: { $in: docs.flatMap((doc) => (doc.poolId ? [doc.poolId] : [])) },
	})
		.select("name")
		.lean();
	const poolName = new Map(pools.map((pool) => [String(pool._id), pool.name]));
	return {
		items: docs.map((doc) => ({
			description: doc.description,
			id: String(doc._id),
			mapPool: poolName.get(String(doc.poolId)) ?? null,
			name: doc.name,
		})),
	};
}

/**
 * Put one server on a template staff marked, off the one it was on; it applies
 * at the next map change. A template staff did not mark is refused, also one
 * that is gone. The caller checks who may move the server. `log` runs only
 * when the server moved; `from` is the name of its old template.
 */
export async function moveToSponsorTemplate(
	serverId: string,
	templateId: string,
	log: (
		moved: { from: string | null; to: string },
		session: mongoose.ClientSession
	) => Promise<unknown>
): Promise<void> {
	await withTransaction(async (session) => {
		const from = await templateOfServer(serverId, session);
		const template = await ServerTemplateModel.findOneAndUpdate(
			{ _id: templateId, sponsorPick: true },
			{ $addToSet: { serverIds: serverId } },
			{ returnDocument: "before", session }
		).lean<TemplateDoc>();
		if (!template) {
			throw new HttpError(
				409,
				TEMPLATE_NOT_OFFERED.code,
				"This template is not one you can pick. Choose one from the list."
			);
		}
		if (template.serverIds.some((id) => String(id) === serverId)) {
			return;
		}
		await ServerTemplateModel.updateMany(
			{ _id: { $ne: template._id }, serverIds: serverId },
			{ $pull: { serverIds: serverId } },
			{ session }
		);
		await noteTemplateChange([serverId], session);
		await log({ from: from?.name ?? null, to: template.name }, session);
	});
}

/**
 * Put a server on a template its sponsor picked; anybody but the active
 * sponsor gets the answer of a server that does not exist.
 */
export async function pickSponsorTemplate(
	userId: string,
	serverId: string,
	templateId: string,
	log: LogSave
): Promise<SponsorTemplatePicked> {
	const server = await GameServerModel.findById(serverId)
		.select("address alias")
		.lean<{
			_id: mongoose.Types.ObjectId;
			address: string;
			alias?: string | null;
		}>();
	const sponsor = server ? await findServerSponsor(server) : null;
	if (!server || sponsor?.userId !== userId) {
		throw notFound("You do not sponsor this server");
	}
	await moveToSponsorTemplate(serverId, templateId, ({ to }, session) =>
		log(
			`picked server template ${to} (${templateId}) for ${connectTarget(server)} (${serverId}) as its sponsor; applies at the next map change`,
			session
		)
	);
	return { serverId, templateId };
}
