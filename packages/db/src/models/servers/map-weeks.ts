// The map of the week (titantf/titan#377): one row per week with its map, what
// was done to each map pool (so it is undone after the week), and which
// servers have the file. The settings are one row. Written by the `map-week`
// job and staff; states: @hype/contracts/staff-map-week.
import {
	MAP_WEEK_POOL_STATES,
	MAP_WEEK_SOURCES,
	type MapWeekPoolState,
	type MapWeekSource,
} from "@hype/contracts/staff-map-week";
import { Schema, type Types } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;
type Id = Types.ObjectId;

const mapWeekSchema = new Schema(
	{
		/** The Monday the week starts on (UTC), "2026-12-21". */
		_id: { required: true, type: String },
		by: { enum: MAP_WEEK_SOURCES, required: true, type: String },
		/** What each server answered when it was asked for the map's file. */
		checks: {
			default: [],
			type: [
				new Schema(
					{
						askedAt: { required: true, type: Date },
						commandId: { default: null, type: ObjectId },
						/** Null while it has not answered. */
						has: { default: null, type: Boolean },
						serverId: { ref: "GameServer", required: true, type: ObjectId },
					},
					{ _id: false }
				),
			],
		},
		map: { maxlength: 63, required: true, type: String },
		pools: {
			default: [],
			type: [
				new Schema(
					{
						at: { required: true, type: Date },
						/** The vote group the map was put in; "" for none. */
						group: { default: "", type: String },
						map: { maxlength: 63, required: true, type: String },
						message: { default: "", maxlength: 400, type: String },
						name: { default: "", type: String },
						poolId: { ref: "MapPool", required: true, type: ObjectId },
						state: { enum: MAP_WEEK_POOL_STATES, required: true, type: String },
					},
					{ _id: false }
				),
			],
		},
	},
	{ collection: "server_map_weeks", timestamps: true, versionKey: false }
);
mapWeekSchema.index({ "pools.state": 1 });

export const MapWeekModel = defineModel("MapWeek", mapWeekSchema);

export interface MapWeekCheckRow {
	askedAt: Date;
	commandId: Id | null;
	has: boolean | null;
	serverId: Id;
}

export interface MapWeekPoolRow {
	at: Date;
	group: string;
	map: string;
	message: string;
	name: string;
	poolId: Id;
	state: MapWeekPoolState;
}

/** A stored week, as `lean()` reads it. */
export interface MapWeekRow {
	_id: string;
	by: MapWeekSource;
	checks: MapWeekCheckRow[];
	map: string;
	pools: MapWeekPoolRow[];
}

export const MAP_WEEK_SETTINGS_KEY = "map-week";

const mapWeekSettingsSchema = new Schema(
	{
		key: { default: MAP_WEEK_SETTINGS_KEY, type: String, unique: true },
		/** The maps the weeks go through, in order. */
		list: { default: [], type: [String] },
		/** Map pools get the map of the week. An admin switches it on. */
		live: { default: false, type: Boolean },
	},
	{
		collection: "server_map_week_settings",
		timestamps: true,
		versionKey: false,
	}
);

export const MapWeekSettingsModel = defineModel(
	"MapWeekSettings",
	mapWeekSettingsSchema
);
