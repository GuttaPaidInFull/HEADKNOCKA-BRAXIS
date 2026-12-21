# Changelog

## 1.4.0
- Braxis's own reports: `/report` for players (a small menu with their reports and staff's answers), the Reports tab for staff (list, chat, take, solve, go to, bring, heal, revive). Settings under `reports` in the config.
- With HEADKNOCKA-REPORTS running, Braxis supports it instead: `/report` opens its menu and the Reports tab shows and answers its reports, with a button for its full menu.
- Server page: no FiveM function any more (the list was empty on FasterMP). It lists resources with commands plus `watchResources`, and any typed name can be started or restarted.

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
