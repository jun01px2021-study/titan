// Unix seconds and object ids, as the quest files pass them.
import { mongoose } from "@hype/db";

import type { ObjectId } from "../core/types";

export type Id = ObjectId | string;

export const MS = 1000;

export const unix = (d: Date | null | undefined) =>
	d ? Math.floor(d.getTime() / MS) : null;

export const toId = (id: Id) =>
	typeof id === "string" ? new mongoose.Types.ObjectId(id) : id;
