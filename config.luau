-- Braxis settings. `restart HEADKNOCKA-BRAXIS` after a change.

Config = {
	serverName = "the city", -- your server's name, in ban messages, notices and the Overview

	-- "auto": XEL when xel_core runs, otherwise standalone (FasterMP only). "none": always standalone.
	-- Standalone keeps staff ranks itself (standaloneGroups below) and leaves out money, items and jobs.
	framework = "auto",

	commands = { "ssm", "admin", "braxis" }, -- each opens the panel (the Home key too)

	theme = "crimson", -- the panel's look until a staff member picks one: "crimson", "command" or "mono"
	maxPlayers = 100, -- shown on the Overview only (server.toml max_players)

	warnings = { limit = 3, days = 7 }, -- this many warnings in this many days kicks them
	durations = { 1, 6, 24, 72, 168, 720 }, -- ban lengths offered, in hours (Permanent too for who may)

	keep = { logs = 500, seen = 500, notes = 50, warnings = 50 },

	-- Resources shown on the Server page besides those with commands (FasterMP has no full list).
	watchResources = { "xel_core", "HEADKNOCKA-REPORTS" },

	-- Resources the panel never stops (restart still works).
	protected = { "HEADKNOCKA-BRAXIS", "xel_core", "xel_character", "xel_chat", "xel_id", "chat", "voice" },

	-- What each staff group (XEL's, or standaloneGroups) may do in the panel. A group has everything of the groups before it.
	-- The server's own admins (admins.txt) and the group "owner" have all of it. A permission can also be
	-- given one by one in xel_core/config/permissions.luau as "braxis.<name>" (e.g. "braxis.bans.perm").
	ranks = {
		helper = {
			"panel", "players.view", "players.teleport", "players.revive", "players.message", "players.notes",
			"players.warn", "logs.view", "tools.teleport", "reports.handle",
		},
		mod = {
			"players.freeze", "players.slap", "players.kick", "bans.view", "bans.temp", "bans.offline",
			"esx.view", "tools.noclip", "tools.godmode", "tools.vehicles", "server.announce", "server.cleanup",
		},
		admin = {
			"bans.perm", "bans.edit", "bans.remove", "esx.money", "esx.items", "esx.job", "players.identifiers",
			"server.world", "server.bringall", "server.resources", "audit.view", "access.manage",
		},
	},
	order = { "helper", "mod", "admin" }, -- the groups above, lowest first

	-- The city's owners: each gets XEL's owner group and FasterMP server admin (admins.txt)
	-- every time they join. Their identifiers are on the Players page (Identifiers):
	-- "fluxer:123456789012345678" or "license:<key>".
	owners = {},

	-- XEL groups that also make someone a FasterMP server admin (F9's tools, FasterMP's admin
	-- commands, everything in Braxis). Given when the group is set and when they join.
	-- Server admin can run code on the server (F9 > code): keep this to the people you trust most.
	serverAdminGroups = { "owner" },

	-- Reports. Braxis has its own: /report for players, the Reports tab for staff (permission reports.handle).
	-- With HEADKNOCKA-REPORTS running, Braxis uses that instead (its menu on /report, its reports in the tab).
	reports = {
		command = "report", -- false: no /report from Braxis
		categories = { "Player", "Bug", "Help", "Other" },
		cooldown = 60, -- seconds between two reports of one player
		maxOpen = 3, -- open reports one player may have
		minText = 5,
		maxText = 600,
		keep = 300, -- reports kept (solved ones go first)
		useHeadknockaReports = true, -- false: always Braxis's own, even with HEADKNOCKA-REPORTS running
	},

	-- Standalone only: the staff ranks Braxis keeps itself (given on the Access page). `group` names
	-- match `ranks` and `order` above; a higher level outranks a lower one.
	standaloneGroups = {
		{ group = "helper", label = "Helper", level = 10 },
		{ group = "mod", label = "Moderator", level = 20 },
		{ group = "admin", label = "Admin", level = 30 },
		{ group = "owner", label = "Owner", level = 100 },
	},
}
