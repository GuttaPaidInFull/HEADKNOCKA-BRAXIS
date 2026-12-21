-- HEADKNOCKA-BRAXIS: its way into XEL's core. Copy this file to resources/xel_core/server/braxis.luau and add
-- "server/braxis.luau" to the end of server_scripts in resources/xel_core/resource.toml, then restart xel_core.
-- Without it Braxis still runs, but XEL's staff commands (freeze, car, repair, dv), the job, group and item lists,
-- the rank check and the XEL menus button don't work from the panel.
-- License: AGPL-3.0-or-later, as HEADKNOCKA-BRAXIS.

-- Braxis (HEADKNOCKA-BRAXIS) is the staff panel: /ssm, /admin and /braxis belong to it. XEL's own
-- menus moved to /xeladmin (commands.luau) and open from the panel too. This is its way into the core:
-- what only xel_core can reach (the staff commands, jobs, groups, items, freeze state, rank order).
-- Provided functions must not wait, so a staff command runs in a thread of its own and answers the
-- staff member with XEL notices, as /admin's menus do.
local function braxis_label(v)
	if type(v) == "function" then
		local ok, t = pcall(v)
		return ok and tostring(t) or nil
	end
	return v ~= nil and tostring(v) or nil
end

provide("braxis", function(source, op, args)
	args = type(args) == "table" and args or {}
	if op == "lists" then
		local jobs, groups, items = {}, {}, {}
		for name, j in Config.jobs or {} do
			local grades = {}
			for i, g in j.grades or {} do
				table.insert(grades, { grade = i - 1, label = braxis_label(g.label) or g.name or tostring(i - 1) })
			end
			table.insert(jobs, { name = name, label = braxis_label(j.label) or name, grades = grades })
		end
		table.sort(jobs, function(a, b) return a.label < b.label end)
		for i, g in Config.groups or {} do
			table.insert(groups, { group = g.name, label = braxis_label(g.label) or g.name, level = i })
		end
		for name, it in Config.items or {} do
			table.insert(items, { name = name, label = braxis_label(it.label) or name })
		end
		table.sort(items, function(a, b) return a.label < b.label end)
		return { jobs = jobs, groups = groups, items = items }
	end
	local p = type(source) == "number" and XEL.getPlayer(source)
	if not p then
		return false, "no_character"
	end
	if op == "outranks" then
		local them = XEL.getPlayer(tonumber(args.target) or -1)
		return them ~= nil and Core.outranks(source, them)
	elseif op == "frozen" then
		local s = Core.sessions[tonumber(args.target) or -1]
		return s ~= nil and s.frozen == true
	elseif op == "xelmenu" then
		if not (p:can("command.admin") or is_admin(source)) then
			return false, "not_allowed"
		end
		XEL.thread(function()
			if Core.ready then
				Core.admin.open(p)
			end
		end)
		return true
	elseif op == "staff" then
		local name = type(args.name) == "string" and args.name or ""
		local fn = Core.staff[name]
		if not fn then
			return false, "unknown_command"
		end
		if not (p:can("command." .. name) or is_admin(source)) then
			return false, "not_allowed"
		end
		local a = type(args.args) == "table" and table.clone(args.args) or {}
		if a.player ~= nil then
			a.player = XEL.getPlayer(tonumber(a.player) or -1)
			if not a.player then
				return false, "offline"
			end
		end
		XEL.thread(function()
			if not Core.ready then
				return
			end
			fn({
				source = source,
				player = p,
				isConsole = false,
				reply = function(text)
					p:notify(tostring(text), "info", 7000)
				end,
			}, a)
		end)
		return true
	end
	return false, "unknown_op"
end)
