// Natives of pets_tf2 (game/server/plugins/pets_tf2): a pet on loan until the map
// ends, such as the Mini Monoculus of titan-consumables (titantf/titan#935). The
// pet is one of configs/pets.cfg and behaves like every other pet: it is only for
// show, without collision, and nobody can shoot it. Optional dependency: include
// with REQUIRE_PLUGIN undefined and guard calls with
// GetFeatureStatus(FeatureType_Native, "TitanPets_Lend").
#if defined _titan_pets_included
 #endinput
#endif
#define _titan_pets_included

/** This server has pet `pet` (its number in pets.cfg) and its model. */
native bool TitanPets_CanLend(int pet);

/**
 * Pet `pet` follows `client` in place of their own one until the map ends or they
 * leave. Their own pet stays saved. The player needs no access to the pet. A
 * second call changes the pet. False when the player or the pet is not here.
 */
native bool TitanPets_Lend(int client, int pet);

/** The number of the pet `client` has on loan, 0 without one. */
native int TitanPets_Lent(int client);

public SharedPlugin __pl_titan_pets =
{
	name = "pets_tf2",
	file = "pets_tf2.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_pets_SetNTVOptional()
{
	MarkNativeAsOptional("TitanPets_CanLend");
	MarkNativeAsOptional("TitanPets_Lend");
	MarkNativeAsOptional("TitanPets_Lent");
}
#endif
