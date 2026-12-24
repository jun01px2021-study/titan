// The Titan Family Photo (#385): a weekend at the end of the year on which the
// community meets on one server for photos. Six sessions are normal events of
// the calendar; the map comes from a poll with knock-out rounds.
//
//   GET  /api/admin/family-photo               admin   every weekend and its poll
//   PUT  /api/admin/family-photo/server        admin   the photo server
//   POST /api/admin/family-photo               admin   start one on another date
//   POST /api/admin/family-photo/:day/cancel   admin   take it off the calendar
import { z } from "zod";

/** The first day of a weekend, which is also its name ("2027-12-24"). */
export const familyPhotoDaySchema = z.iso.date();

export const familyPhotoDayParamSchema = z.object({
	day: familyPhotoDaySchema,
});

/** PUT /api/admin/family-photo/server: a Titan server, or "" for none. */
export const familyPhotoServerInputSchema = z.object({
	address: z.string().trim().max(120),
});
export type FamilyPhotoServerInput = z.infer<
	typeof familyPhotoServerInputSchema
>;

/** POST /api/admin/family-photo */
export const familyPhotoStartSchema = z.object({
	day: familyPhotoDaySchema,
});
export type FamilyPhotoStart = z.infer<typeof familyPhotoStartSchema>;

/** POST /api/admin/family-photo/:day/cancel */
export const familyPhotoCancelSchema = z.object({
	reason: z.string().trim().min(3).max(500),
});
export type FamilyPhotoCancel = z.infer<typeof familyPhotoCancelSchema>;

const roundSchema = z.object({
	endsAt: z.string(),
	/** In the order of the count; before the end, in the order drawn. */
	maps: z.array(
		z.object({
			map: z.string(),
			/** null until the round is over: a poll shows no count before. */
			votes: z.number().int().nullable(),
		})
	),
	voteId: z.string(),
});

const sessionSchema = z.object({
	endAt: z.string(),
	eventId: z.string(),
	/** Players who answered Going. */
	going: z.number().int(),
	/** Staff took this session off the calendar. */
	removed: z.boolean(),
	startAt: z.string(),
});

export const familyPhotoSchema = z.object({
	cancelled: z.boolean(),
	day: z.string(),
	/** The map that won; null while the poll runs, or when there was none. */
	map: z.string().nullable(),
	rounds: z.array(roundSchema),
	sessions: z.array(sessionSchema),
});
export type FamilyPhoto = z.infer<typeof familyPhotoSchema>;

/** GET /api/admin/family-photo, and the answer to every change. */
export const staffFamilyPhotosSchema = z.object({
	/** Maps of the photo server a poll can draw from. */
	maps: z.number().int(),
	/** The weekend the site adds by itself, and the day it does. */
	next: z.object({ addedOn: z.string(), day: z.string() }),
	/** Newest first. */
	photos: z.array(familyPhotoSchema),
	server: z.object({ address: z.string(), name: z.string() }).nullable(),
});
export type StaffFamilyPhotos = z.infer<typeof staffFamilyPhotosSchema>;
