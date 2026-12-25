// Schemas of /api/admin/access (#498). The features are in ./staff-access.
import { z } from "zod";

import { staffReasonSchema } from "./admin";
import {
	STAFF_ACCESS_KEYS,
	STAFF_ACCESS_ROLES,
	type StaffAccessChange,
	type StaffAccessKey,
	type StaffAccessView,
} from "./staff-access";

const accessKeySchema = z.enum(
	STAFF_ACCESS_KEYS as [StaffAccessKey, ...StaffAccessKey[]]
);

export const staffAccessRoleSchema = z.enum(STAFF_ACCESS_ROLES);

/** What the owner changed; a feature that is missing has its built-in role. */
export const savedStaffAccessSchema = z.partialRecord(
	accessKeySchema,
	staffAccessRoleSchema
);

const actionsSchema = z.array(
	z.object({
		id: z.string(),
		role: staffAccessRoleSchema,
		summary: z.string(),
	})
);

/** `GET /api/admin/access`. */
export const staffAccessViewSchema = z.object({
	features: z.array(
		z.object({
			actions: actionsSchema,
			default: staffAccessRoleSchema,
			key: accessKeySchema,
			role: staffAccessRoleSchema,
		})
	),
	fixed: z.array(z.object({ actions: actionsSchema, area: z.string() })),
}) satisfies z.ZodType<StaffAccessView>;

/** `PUT /api/admin/access/:key` params: features on the list only. */
export const staffAccessParamSchema = z.object({ key: accessKeySchema });

/** `PUT /api/admin/access/:key` body. */
export const setStaffAccessSchema = staffReasonSchema.extend({
	role: staffAccessRoleSchema,
});

export const staffAccessChangeSchema = z.object({
	key: accessKeySchema,
	role: staffAccessRoleSchema,
}) satisfies z.ZodType<StaffAccessChange>;
