# HEADKNOCKA-BRAXIS

Braxis is a full staff panel for [FasterMP](https://github.com/traidy2222/FasterMP) servers running the
[XEL framework](https://github.com/xel-framework/xel) 1.0. Three themes (Crimson, Command, Mono), a clean
modern look, and every action checked on the server.

Open it with `/ssm`, `/admin`, `/braxis` or the Home key. `/noclip` toggles noclip without opening it.
`/goto`, `/bring`, `/sendback` move players at once. XEL's own menus are on `/xeladmin` and the layers
button in the panel's header.

Free and open source (AGPL-3.0). Made by HEADKNOCKA Scripts for Euphoric RP.

## Install

1. Needs a FasterMP server with XEL 1.0 (`xel_core` running).
2. Put the `HEADKNOCKA-BRAXIS` folder in `resources`.
3. Copy `xel_core-hook/braxis.luau` to `resources/xel_core/server/braxis.luau`, and add `"server/braxis.luau"`
   at the end of `server_scripts` in `resources/xel_core/resource.toml`. This is Braxis's way into XEL's core:
   staff commands, jobs, groups, items and the rank check. Without it the panel runs, but those parts don't.
4. Give yourself the owner rank: put your identifier in `Config.owners` (`config.luau`), or run `/claimowner`
   once in game as a server admin (`admins.txt`) or XEL admin. It only works once ever.
5. Optional: [HEADKNOCKA-REPORTS](https://github.com/GuttaPaidInFull/HEADKNOCKA-REPORTS) for the Reports tab.

## Pages
- **Reports:** with HEADKNOCKA-REPORTS: the open reports, claimed, answered and closed in game.
- **Overview:** players online (with a 24-hour chart), warnings today, active bans, uptime, staff online, recent staff actions.
- **Players:** everyone online. Each player has:
  - Moderate: message, warn, freeze, slap, kick, ban.
  - Move: go to, bring, send back, spectate.
  - Care: revive, heal (also fills hunger and thirst), add a note.
  - Character: money (cash, bank, marked bills), items (names suggested from XEL's list), set job.
  - Tabs for warnings, notes, money and items, and identifiers.
- **Bans:** search, show expired, edit, unban, ban someone offline (players seen recently).
- **Economy:** XEL's money journal for one online player, by account.
- **Tools:** noclip, god mode, to waypoint, to coords, back, copy coords, revive me, spawn/repair/delete a car, clear cars around you, announcement.
- **Server:** running resources (restart, stop, start again), the world (time, weather, traffic, people on foot), bring everyone.
- **Logs:** every staff action, searchable.
- **Access:** give XEL staff groups; what each group can do.

## Who can do what
By XEL staff group (xel_core/config/permissions.luau): helper, then mod, then admin, each with everything below it; owner and the server's own admins (admins.txt) can do everything. The lists are in `config.luau`. One permission can also be given to a group as `braxis.<name>` in xel_core's permissions. Nobody can act on someone of their own group or above.

## How it works
- The page asks the server (`braxis:call`) and the server checks every request again.
- What only XEL's core can do comes through `provide("braxis")` in `xel_core/server/braxis.luau` (step 3 above): XEL's own staff commands (freeze, car, repair, dv), jobs, groups and items, and the rank check. A request there runs XEL's command with XEL's own permission check, and its answer comes as an XEL notice.
- Bans are this resource's own list (store.json), checked as a player connects (`player_connecting`) and again when they join. A ban covers their FasterMP license and their Fluxer account if they have one. FasterMP gives no hardware tokens, so there is no PC ban.
- Warnings: 3 in 7 days kicks them (`config.luau`). Warnings, notes, the seen list and the log are in store.json too.
- Spectate is FasterMP's own `/spectate`, for the server's admins only. `/spectate` alone stops it.
- God mode also tells the server's god-mode check (`anticheat.exempt`) to leave staff alone.

## Not on FasterMP (FiveM Braxis had these)
The anticheat side (backdoor scan, script vault, menu traps, detections), screenshots, voice mute, invisibility, player names over heads, entity remover, reports and appeals, Discord webhooks. FasterMP's sandbox has no file access, no screenshots and no hardware IDs; the rest can come later.

## Moving players and admins (1.1.0)

- `/goto <id>`, `/bring <id>`, `/sendback [id]` (also `/return`): staff with `players.teleport`. They replace FasterMP's moderation `/goto` and `/bring` (which only sent an invitation). `/sendback` with no id sends you back where you were before your last /goto.
- Access page: "Give a staff group" sets XEL groups (helper, mod, admin, owner). Server admins also get a "Server admin (FasterMP)" card that adds or removes a player in admins.txt.

## Licence

AGPL-3.0-or-later: free to use, change and share, but anyone who runs a changed copy on a server must offer
its source. It began as a rebrand of the SecureServe AC panel (AGPL-3.0). See LICENSE and NOTICE.md.
