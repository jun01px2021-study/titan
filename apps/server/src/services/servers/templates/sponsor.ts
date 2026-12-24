// The template side of sponsored servers (titantf/titan#1746): the templates
// staff marked with "sponsors can pick this", and a sponsor putting their own
// server on one of them. The sponsor pages are titantf/titan#672.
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
import { noteTemplateChange, type TemplateDoc } from "./lookup";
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
 * Put a server on a template its sponsor picked; it applies at the next map
 * change. Anybody but the active sponsor gets the answer of a server that does
 * not exist. A template staff did not mark is refused, also one that is gone.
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
	await withTransaction(async (session) => {
		const template = await ServerTemplateModel.findOneAndUpdate(
			{ _id: templateId, sponsorPick: true },
			{ $addToSet: { serverIds: server._id } },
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
			{ _id: { $ne: template._id }, serverIds: server._id },
			{ $pull: { serverIds: server._id } },
			{ session }
		);
		await noteTemplateChange([server._id], session);
		await log(
			`picked server template ${template.name} (${templateId}) for ${connectTarget(server)} (${serverId}) as its sponsor; applies at the next map change`,
			session
		);
	});
	return { serverId, templateId };
}
