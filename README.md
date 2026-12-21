# HEADKNOCKA-BRAXIS

Braxis is a full staff panel for [FasterMP](https://github.com/traidy2222/FasterMP) servers. It runs on its own,
or with the [XEL framework](https://github.com/xel-framework/xel) 1.0 for the character parts (money, items, jobs).
Three themes (Crimson, Command, Mono), a clean modern look, and every action checked on the server.

![Braxis overview](docs/overview.png)

Open it with `/ssm`, `/admin`, `/braxis` or the Home key. `/noclip` toggles noclip without opening it.
`/goto`, `/bring`, `/sendback` move players at once.

Free and open source (AGPL-3.0). Made by HEADKNOCKA Scripts for Euphoric RP.

## What you need

- A FasterMP server. Nothing in FasterMP itself is changed: Braxis only uses FasterMP's documented script API.
- Optional: XEL 1.0. Without it Braxis runs standalone (below).
- Optional: [HEADKNOCKA-REPORTS](https://github.com/GuttaPaidInFull/HEADKNOCKA-REPORTS). Braxis has its own reports; with HEADKNOCKA-REPORTS it uses that one instead.

## Install

1. Put the `HEADKNOCKA-BRAXIS` folder in your server's `resources` folder. It starts on its own.
2. Set `serverName` in `config.luau`.
3. Make yourself the owner: put your identifier in `Config.owners`, or type `/claimowner` once in game as a
   server admin (`admins.txt`). It only works once ever.
4. With XEL only: copy `xel_core-hook/braxis.luau` to `resources/xel_core/server/braxis.luau` and add
   `"server/braxis.luau"` at the end of `server_scripts` in `resources/xel_core/resource.toml`. It is Braxis's way
   into XEL's core (its staff commands, jobs, groups, items, the rank check).

### With XEL or standalone

`framework = "auto"` (the default) uses XEL whenever `xel_core` runs, and runs standalone otherwise;
`"none"` always runs standalone. All framework calls go through `framework.luau`, so another framework can be
put under Braxis there without touching the rest.

| | With XEL | Standalone |
|---|---|---|
| Staff ranks | XEL's groups | Braxis keeps them (`standaloneGroups`), given on the Access page |
| Go to, bring, send back, revive, heal, freeze | XEL | In the player's own game (FasterMP API) |
| Bans, warnings, notes, logs, kick, spectate, noclip, god mode, server tools | yes | yes |
| Money, items, jobs, Economy page | yes | off |
| Spawn and delete cars | yes | off (repair works) |

## Reports

Braxis has its own reports, no other resource needed:

- Players type `/report` for a small menu: pick what it's about, write what happened, see their reports and staff's answers, answer back. `/report <text>` sends one straight away.
- Staff get a notice, and handle them on the **Reports** tab: Active, Solved, All; take it, solve it, answer in the chat; go to, bring, heal or revive the player, or open their player page.
- Settings in `config.luau` under `reports` (command, categories, cooldown, limits). `command = false` turns `/report` off.

With [HEADKNOCKA-REPORTS](https://github.com/GuttaPaidInFull/HEADKNOCKA-REPORTS) running, Braxis supports it instead of its own: `/report` opens HEADKNOCKA-REPORTS's menu, and the Reports tab lists and answers its reports, with a button for its full staff menu (tags, timeline, players nearby, staff chat, stats). `useHeadknockaReports = false` keeps Braxis's own.

| Reports tab | Players' /report |
|---|---|
| ![Reports tab](docs/reports.png) | ![Report menu](docs/report-menu.png) |

## For other resources

Add your own buttons to a player's page (shown under "More", for staff with the permission you name):

```lua
-- server side of your resource
call("HEADKNOCKA-BRAXIS", "addPlayerAction", "my-jail", { id = "jail", label = "Jail", icon = "fa-lock", perm = "players.kick" })
provide("braxisAction", function(staff, id, target)
    -- staff and target are server ids
    return true, "Jailed." -- shown to the staff member, and the action goes in Braxis's log
end)
```

Also: `call("HEADKNOCKA-BRAXIS", "can", src, "bans.perm")`, `call("HEADKNOCKA-BRAXIS", "isBanned", identifier)`,
and `call("HEADKNOCKA-BRAXIS", "run", src, "players.heal", { target = id })` runs a panel action as staff member
`src`, with the same checks and log.

## Pages
- **Reports:** players' reports (Braxis's own, or HEADKNOCKA-REPORTS's): take, answer, solve, go to, bring, heal, revive.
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
- **Server:** resources (restart, stop, start again; FasterMP lists only those with commands, type any other name), the world (time, weather, traffic, people on foot), bring everyone.
- **Logs:** every staff action, searchable.
- **Access:** give staff groups (XEL's, or Braxis's own standalone); what each group can do.

## Who can do what
By staff group (XEL's, or `standaloneGroups` without XEL): helper, then mod, then admin, each with everything below it; owner and the server's own admins (admins.txt) can do everything. The lists are in `config.luau`. One permission can also be given to a group as `braxis.<name>` in xel_core's permissions. Nobody can act on someone of their own group or above.

## How it works
- The page asks the server (`braxis:call`) and the server checks every request again.
- With XEL, what only XEL's core can do comes through `provide("braxis")` in `xel_core/server/braxis.luau` (install step 4): XEL's own staff commands (freeze, car, repair, dv), jobs, groups and items, and the rank check. A request there runs XEL's command with XEL's own permission check, and its answer comes as an XEL notice.
- Bans are this resource's own list (store.json), checked as a player connects (`player_connecting`) and again when they join. A ban covers their FasterMP license and their Fluxer account if they have one. FasterMP gives no hardware tokens, so there is no PC ban.
- Warnings: 3 in 7 days kicks them (`config.luau`). Warnings, notes, the seen list and the log are in store.json too.
- Spectate is FasterMP's own `/spectate`, for the server's admins only. `/spectate` alone stops it.
- God mode also tells the server's god-mode check (`anticheat.exempt`) to leave staff alone.

## Not on FasterMP
The FiveM version's anticheat side (backdoor scan, script vault, menu traps, detections), screenshots, voice mute,
invisibility and PC bans. FasterMP's sandbox has no file access, no screenshots and no hardware IDs.

## Moving players and admins (1.1.0)

- `/goto <id>`, `/bring <id>`, `/sendback [id]` (also `/return`): staff with `players.teleport`. They replace FasterMP's moderation `/goto` and `/bring` (which only sent an invitation). `/sendback` with no id sends you back where you were before your last /goto.
- Access page: "Give a staff group" sets XEL groups (helper, mod, admin, owner). Server admins also get a "Server admin (FasterMP)" card that adds or removes a player in admins.txt.

## Licence

AGPL-3.0-or-later: free to use, change and share, but anyone who runs a changed copy on a server must offer
its source. It began as a rebrand of the SecureServe AC panel (AGPL-3.0). See LICENSE and NOTICE.md.
