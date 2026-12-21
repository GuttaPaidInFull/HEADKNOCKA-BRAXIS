# Changelog

## 1.3.0
- Runs without a framework: `framework = "auto"` uses XEL when it runs, standalone otherwise (`framework.luau`). Standalone keeps staff ranks itself and does moving, reviving, healing and freezing in the player's game; money, items and jobs are off.
- Other resources can add buttons to a player's page (`addPlayerAction` / `braxisAction`), and run panel actions as a staff member (`run`): HEADKNOCKA-REPORTS 2.0 uses this for its player actions.
- `serverName` in the config (ban messages, notices, Overview); the commands that open the panel are in the config too.
- Fixed: the Reports tab and `/reports` refused owners and server admins (`reports.handle` was missing from the full permission list).

## 1.2.0

First public release.
- Reports tab: hands over to HEADKNOCKA-REPORTS's staff view, with a badge of open reports. New permission `reports.handle` (helper and up).
- Ships the xel_core hook (`xel_core-hook/braxis.luau`) as a drop-in file.

## 1.1.0
- `/goto`, `/bring`, `/sendback`, `/return`; `/noclip`; giving staff groups up to your own rank; owners (`Config.owners`, `/claimowner`) are FasterMP server admins; server cap shown.

## 1.0.0
- The panel on FasterMP: Overview, Players, Bans, Economy, Tools, Server, Logs, Access; three themes.
