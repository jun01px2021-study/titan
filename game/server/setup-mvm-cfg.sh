# shellcheck shell=bash
# Sourced by setup.sh (TF, ENV, tf2_write, say): cfg/titan-mvm.cfg, run by server.cfg at every map start.
# Defenders: TF2's own limits, no plugin. sm_cvar sets them even where TF2 hides them from cfgs.
# TITAN_MVM_EXTENDED_UPGRADES (titantf/titan#1640): 1 = the extended upgrade station, 0 = TF2's own list.
[[ ${TITAN_MVM_EXTENDED_UPGRADES:=1} == [01] ]] || { say "bad TITAN_MVM_EXTENDED_UPGRADES in $ENV (0 or 1)"; exit 2; }
tf2_write "$TF/cfg/titan-mvm.cfg" 644 <<CFG
// Written by game/server/setup.sh from TITAN_MVM_DEFENDERS and TITAN_MVM_EXTENDED_UPGRADES in $ENV.
sm_cvar tf_mvm_defenders_team_size $TITAN_MVM_DEFENDERS
sm_cvar tf_mvm_max_connected_players 10
sm_cvar titan_mvm_extended_upgrades $TITAN_MVM_EXTENDED_UPGRADES
CFG
