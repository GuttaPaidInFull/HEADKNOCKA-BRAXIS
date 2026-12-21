-- Braxis · HEADKNOCKA staff panel for FasterMP. With XEL 1.0 or standalone (framework.luau).
-- /ssm, /admin and /braxis open it. Everything the page asks comes here as "braxis:call" and is checked
-- again on this side: the page only asks. XEL is reached through its SDK (xel.luau) and, for what only the
-- core can do (its staff commands, freeze, rank order, jobs and items), through xel_core's provide("braxis").

local ALL_PERMS = {
	"panel", "players.view", "players.teleport", "players.spectate", "players.freeze", "players.slap",
	"players.revive", "players.warn", "players.kick", "players.notes", "players.message", "players.identifiers",
	"bans.view", "bans.temp", "bans.perm", "bans.offline", "bans.edit", "bans.remove",
	"server.announce", "server.cleanup", "server.resources", "server.world", "server.bringall",
	"esx.view", "esx.money", "esx.items", "esx.job",
	"tools.noclip", "tools.godmode", "tools.teleport", "tools.vehicles",
	"logs.view", "audit.view", "access.manage", "reports.handle",
}

local startedAt = os.time()

---------------------------------------------------------------------------
-- What is kept (the resource's store.json)
---------------------------------------------------------------------------
local bans = store.get("bans") or {} -- list of {id, name, ids = {...}, reason, by, created, expires (0 = never), active, source}
local nextBan = store.get("nextBan") or 1
local warns = store.get("warns") or {} -- key -> list of {reason, by, t}
local notes = store.get("notes") or {} -- key -> list of {text, by, t}
local seen = store.get("seen") or {} -- key -> {key, name, char, fluxer, seen}
local logs = store.get("logs") or {} -- newest first: {t, actor, action, target, detail}
local samples = store.get("samples") or {} -- {t, n}, one each 10 minutes, a day of them

local function save(key, value)
	local ok, err = pcall(store.set, key, value)
	if not ok then
		print("[braxis] could not save " .. key .. ": " .. tostring(err))
	end
end

local function trimList(list, max)
	while #list > max do
		table.remove(list)
	end
end

---------------------------------------------------------------------------
-- Players and their keys
---------------------------------------------------------------------------
local function plat(id)
	local ok, p = pcall(player, id)
	if ok then
		return p
	end
	return nil
end

local function keyOf(id)
	local p = plat(id)
	return p and p.key and ("license:" .. p.key) or nil
end

local function idsOf(id)
	local p = plat(id)
	local list = {}
	if p and p.key then
		table.insert(list, "license:" .. p.key)
	end
	if p and type(p.fluxer) == "table" and p.fluxer.id then
		table.insert(list, "fluxer:" .. tostring(p.fluxer.id))
	end
	return list
end

local function nameOf(id)
	local x = XEL.getPlayer(id)
	if x and x.fullname then
		return x.fullname
	end
	local p = plat(id)
	return p and p.name or ("#" .. tostring(id))
end

local function clean(text, max)
	if type(text) ~= "string" then
		return nil
	end
	text = text:gsub("[%c]", " "):gsub("^%s+", ""):gsub("%s+$", "")
	if text == "" then
		return nil
	end
	if #text > max then
		text = text:sub(1, max)
	end
	return text
end

local function online()
	local list = {}
	local ok, all = pcall(players)
	if ok and type(all) == "table" then
		for _, p in ipairs(all) do
			table.insert(list, p)
		end
	end
	return list
end

---------------------------------------------------------------------------
-- Who may do what
---------------------------------------------------------------------------
local function groupLevel(name)
	local g = FW.groups()[name]
	return g and g.level or 0
end

local function levelOf(src)
	if is_admin(src) then
		return 1000
	end
	local x = XEL.getPlayer(src)
	return x and groupLevel(x.group) or 0
end

local function rankLabel(src)
	local x = XEL.getPlayer(src)
	if not x then
		return is_admin(src) and "Server admin" or nil
	end
	local g = FW.groups()[x.group]
	if x.group == "user" or not g then
		return is_admin(src) and "Server admin" or nil
	end
	return g.label or x.group
end

local function permsOf(src)
	local out = {}
	local x = XEL.getPlayer(src)
	if is_admin(src) or (x and x.group == "owner") then
		for _, name in ipairs(ALL_PERMS) do
			out[name] = true
		end
	elseif x then
		for _, group in ipairs(Config.order) do
			if x:isAtLeast(group) then
				for _, name in ipairs(Config.ranks[group] or {}) do
					out[name] = true
				end
			end
		end
		for _, name in ipairs(ALL_PERMS) do
			if not out[name] and x:can("braxis." .. name) then
				out[name] = true
			end
		end
	end
	-- Spectating is FasterMP's own, for the server's admins (admins.txt) only.
	out["players.spectate"] = is_admin(src) == true
	return out
end

local function may(src, perm)
	return permsOf(src)[perm] == true
end

-- xel_core's way in (server/euphoric.luau). Never waits.
local function core(op, src, args)
	if not FW.xel() then
		return FW.core(op, src, args)
	end
	local ok, a, b = pcall(call, "xel_core", "braxis", src, op, args or {})
	if not ok then
		return nil, tostring(a)
	end
	return a, b
end

local function outranks(src, target)
	if src == target then
		return true
	end
	-- Still choosing a character: only the server's own admins are out of reach.
	if not XEL.getPlayer(target) then
		return is_admin(src) or not is_admin(target)
	end
	local yes = core("outranks", src, { target = target })
	return yes == true
end

---------------------------------------------------------------------------
-- The staff log
---------------------------------------------------------------------------
local function log(src, action, target, detail)
	local actor = src == 0 and "Console" or (nameOf(src) .. " [" .. tostring(src) .. "]")
	table.insert(logs, 1, { t = os.time(), actor = actor, action = action, target = target, detail = detail })
	trimList(logs, Config.keep.logs)
	save("logs", logs)
	print("[braxis] " .. actor .. " " .. action .. (target and (" " .. target) or "") .. (detail and (" · " .. detail) or ""))
end

local function targetLabel(id)
	return nameOf(id) .. " [" .. tostring(id) .. "]"
end

---------------------------------------------------------------------------
-- Bans
---------------------------------------------------------------------------
local function banActive(b)
	return b.active and (b.expires == 0 or b.expires > os.time())
end

local function banFor(ids)
	for _, b in ipairs(bans) do
		if banActive(b) then
			for _, have in ipairs(b.ids or {}) do
				for _, id in ipairs(ids) do
					if have == id then
						return b
					end
				end
			end
		end
	end
	return nil
end

local function banText(b)
	local length = b.expires == 0 and "permanently" or ("until " .. os.date("!%b %d %Y %I:%M %p UTC", b.expires))
	return "You are banned from " .. Config.serverName .. " " .. length .. ". Reason: " .. (b.reason or "none") .. " (ban #" .. b.id .. ")"
end

local function addBan(src, name, ids, reason, hours, sourceTag)
	local b = {
		id = nextBan, name = name or "?", ids = ids, reason = reason or "No reason given",
		by = src == 0 and "Console" or nameOf(src), created = os.time(),
		expires = hours == 0 and 0 or (os.time() + math.floor(hours * 3600)), active = true, source = sourceTag,
	}
	nextBan = nextBan + 1
	table.insert(bans, 1, b)
	save("bans", bans)
	save("nextBan", nextBan)
	return b
end

on("player_connecting", function(p)
	if type(p) ~= "table" then
		return
	end
	local ids = {}
	if p.key then
		table.insert(ids, "license:" .. p.key)
	end
	if type(p.fluxer) == "table" and p.fluxer.id then
		table.insert(ids, "fluxer:" .. tostring(p.fluxer.id))
	end
	local b = banFor(ids)
	if b then
		print("[braxis] refused " .. tostring(p.name) .. ": ban #" .. b.id)
		connecting.done(p, banText(b))
	end
end)

on("player_joined", function(p)
	if type(p) ~= "table" or not p.id then
		return
	end
	local ids = idsOf(p.id)
	local b = banFor(ids)
	if b then
		kick(p.id, banText(b))
		return
	end
	local key = ids[1]
	if key then
		local s = seen[key] or {}
		s.key, s.name, s.seen = key, p.name, os.time()
		s.fluxer = ids[2]
		seen[key] = s
	end
end)

on("player_left", function(p)
	if type(p) ~= "table" or not p.id then
		return
	end
	-- The record still has the key; refresh when they were last here, and keep the list short.
	for _, s in pairs(seen) do
		if s.lastId == p.id then
			s.seen = os.time()
		end
	end
	local list = {}
	for k, s in pairs(seen) do
		table.insert(list, s)
	end
	if #list > Config.keep.seen then
		table.sort(list, function(a, b) return (a.seen or 0) > (b.seen or 0) end)
		local keep = {}
		for i = 1, Config.keep.seen do
			keep[list[i].key] = list[i]
		end
		seen = keep
	end
	save("seen", seen)
end)

---------------------------------------------------------------------------
-- Warnings
---------------------------------------------------------------------------
local function recentWarnings(key)
	local list, since = {}, os.time() - Config.warnings.days * 86400
	for _, w in ipairs(warns[key] or {}) do
		if w.t >= since then
			table.insert(list, w)
		end
	end
	return list
end

---------------------------------------------------------------------------
-- Page messages to a player's game (overlays work with the panel closed)
---------------------------------------------------------------------------
local function toPage(id, action, data)
	net.emit(id, "braxis:nui", { action = action, data = data })
end

---------------------------------------------------------------------------
-- What the page can ask: name -> {perm, fn(src, args) -> ok, message, data}
---------------------------------------------------------------------------
local H = {}
local extraFor -- other resources' player buttons (set below, with addPlayerAction)
local repCounts -- open reports, Braxis's own or HEADKNOCKA-REPORTS's (set below)
local function register(name, perm, fn)
	H[name] = { perm = perm, fn = fn }
end

local function needTarget(src, args, sameRankOk)
	local t = tonumber(args.target)
	if not t or not plat(t) then
		return nil, "They left."
	end
	if not sameRankOk and t ~= src and not outranks(src, t) then
		return nil, "They are your rank or above."
	end
	return t
end

---------------------------------------------------------------------------
-- Reports. Braxis has its own: /report for players, the Reports tab for staff.
-- With HEADKNOCKA-REPORTS running, the tab shows its reports instead (same list, chat and states)
-- and /report opens its menu: Braxis supports it but doesn't need it.
---------------------------------------------------------------------------
local RC = Config.reports or {}
local reports = store.get("reports") or {} -- Braxis's own: list, oldest first
local nextReport = store.get("nextReport") or (#reports + 1)
local lastReport = {} -- src -> os.time

local function extReports()
	if RC.useHeadknockaReports == false then
		return false
	end
	local _, why = call("HEADKNOCKA-REPORTS", "__braxis_probe")
	return type(why) == "string" and string.find(why, "provides no", 1, true) ~= nil
end

local function saveReports()
	while #reports > (RC.keep or 300) do
		local drop = 1
		for i, r in ipairs(reports) do
			if r.state == "solved" then
				drop = i
				break
			end
		end
		table.remove(reports, drop)
	end
	store.set("reports", reports)
	store.set("nextReport", nextReport)
end

local function findReport(id)
	id = tonumber(id)
	for _, r in ipairs(reports) do
		if r.id == id then
			return r
		end
	end
	return nil
end

local function onlineKey(key)
	if not key then
		return nil
	end
	for _, p in ipairs(online()) do
		if keyOf(p.id) == key then
			return p.id
		end
	end
	return nil
end

local function cleanText(text, max)
	if type(text) ~= "string" then
		return ""
	end
	text = text:gsub("[%c]", " "):gsub("%s+", " ")
	text = text:match("^%s*(.-)%s*$") or ""
	return text:sub(1, max or 600)
end

local function repSummary(r)
	return {
		id = r.id, at = r.at, title = r.title, state = r.state, msgs = #r.msgs,
		by = { name = r.by.name, online = onlineKey(r.by.key) }, staff = r.staff and r.staff.name or nil,
	}
end

local function repDetail(r)
	local v = repSummary(r)
	v.chat = r.msgs
	v.solvedBy = r.solvedBy
	return v
end

-- The reports in Braxis's shape, from whichever side keeps them.
repCounts = function()
	if extReports() then
		local c = call("HEADKNOCKA-REPORTS", "counts")
		return type(c) == "table" and { open = c.new or c.open or 0, claimed = c.progress or c.claimed or 0, ext = true } or nil
	end
	local n, p = 0, 0
	for _, r in ipairs(reports) do
		if r.state == "new" then
			n += 1
		elseif r.state == "progress" then
			p += 1
		end
	end
	return { open = n, claimed = p }
end

local function staffWithReports()
	local out = {}
	for _, p in ipairs(online()) do
		if may(p.id, "reports.handle") then
			table.insert(out, p.id)
		end
	end
	return out
end

local function pushMine(src)
	if not src then
		return
	end
	local key = keyOf(src)
	local mine = {}
	for i = #reports, 1, -1 do
		local r = reports[i]
		if r.by.key == key then
			table.insert(mine, repDetail(r))
			if #mine >= 10 then
				break
			end
		end
	end
	net.emit(src, "braxis:pmine", mine)
end

register("reports.list", "reports.handle", function(src, args)
	local filter = args.filter or "active"
	if extReports() then
		local list = call("HEADKNOCKA-REPORTS", "list", filter == "solved" and "solved" or filter == "all" and "all" or "active")
		local out = {}
		for _, r in pairs(type(list) == "table" and list or {}) do
			table.insert(out, {
				id = r.id, at = r.at, title = r.title, state = r.state, msgs = r.msgs, by = r.by,
				staff = type(r.staff) == "table" and table.concat(r.staff, ", ") or nil,
			})
		end
		table.sort(out, function(a, b) return a.id > b.id end)
		return true, nil, { list = out, ext = true }
	end
	local out = {}
	for i = #reports, 1, -1 do
		local r = reports[i]
		if filter == "all" or (filter == "solved") == (r.state == "solved") then
			table.insert(out, repSummary(r))
		end
	end
	return true, nil, { list = out }
end)

register("reports.detail", "reports.handle", function(src, args)
	if extReports() then
		local d = call("HEADKNOCKA-REPORTS", "detail", tonumber(args.id))
		if type(d) ~= "table" then
			return false, "No such report."
		end
		d.staff = type(d.staff) == "table" and table.concat(d.staff, ", ") or nil
		d.ext = true
		return true, nil, d
	end
	local r = findReport(args.id)
	if not r then
		return false, "No such report."
	end
	return true, nil, repDetail(r)
end)

register("reports.reply", "reports.handle", function(src, args)
	local text = cleanText(args.text, RC.maxText)
	if text == "" then
		return false, "Write something first."
	end
	if extReports() then
		local ok, why = call("HEADKNOCKA-REPORTS", "staffDo", src, "msg", { id = tonumber(args.id), text = text })
		return ok == true, why
	end
	local r = findReport(args.id)
	if not r or r.state == "solved" then
		return false, "That report is solved."
	end
	table.insert(r.msgs, { from = "staff", name = nameOf(src), text = text, at = os.time() })
	if r.state == "new" then
		r.state = "progress"
		r.staff = { name = nameOf(src), key = keyOf(src) }
	end
	saveReports()
	local who = onlineKey(r.by.key)
	if who then
		notice(who, "Staff answered your report #" .. r.id .. ": /" .. (RC.command or "report") .. " to read it.")
		pushMine(who)
	end
	return true
end)

register("reports.state", "reports.handle", function(src, args)
	local state = args.state
	if state ~= "new" and state ~= "progress" and state ~= "solved" then
		return false, "Unknown state."
	end
	if extReports() then
		local ok, why = call("HEADKNOCKA-REPORTS", "staffDo", src, "state", { id = tonumber(args.id), state = state })
		return ok == true, why
	end
	local r = findReport(args.id)
	if not r then
		return false, "No such report."
	end
	r.state = state
	if state ~= "new" then
		r.staff = r.staff or { name = nameOf(src), key = keyOf(src) }
	end
	if state == "solved" then
		r.solvedBy, r.solvedAt = nameOf(src), os.time()
		table.insert(r.msgs, { from = "system", name = "System", text = "Solved by " .. nameOf(src) .. ".", at = os.time() })
	end
	saveReports()
	log(src, state == "solved" and "solved report" or "set report", "#" .. r.id, state ~= "solved" and state or nil)
	local who = onlineKey(r.by.key)
	if who then
		if state == "solved" then
			notice(who, "Your report #" .. r.id .. " was solved.")
		end
		pushMine(who)
	end
	return true
end)

-- With HEADKNOCKA-REPORTS: its own full menu (tags, timeline, players nearby, staff chat ...).
register("reports.open", "reports.handle", function(src)
	if not extReports() then
		return false, "HEADKNOCKA-REPORTS isn't running on this server."
	end
	pcall(call, "HEADKNOCKA-REPORTS", "open", src, "staff")
	return true, nil, { close = true }
end)

-- Players: Braxis's own report menu (when HEADKNOCKA-REPORTS isn't there).
local P = {}
P.create = function(src, a)
	local now = os.time()
	if lastReport[src] and now - lastReport[src] < (RC.cooldown or 60) then
		return false, "Wait " .. ((RC.cooldown or 60) - (now - lastReport[src])) .. " s before sending another report."
	end
	local key = keyOf(src)
	local open = 0
	for _, r in ipairs(reports) do
		if r.by.key == key and r.state ~= "solved" then
			open += 1
		end
	end
	if open >= (RC.maxOpen or 3) then
		return false, "You have " .. open .. " open reports already: wait for staff to answer them."
	end
	local title = "Report"
	for _, c in ipairs(RC.categories or {}) do
		if c == a.cat then
			title = c
		end
	end
	local text = cleanText(a.text, RC.maxText)
	if #text < (RC.minText or 5) then
		return false, "Tell staff a little more: at least " .. (RC.minText or 5) .. " characters."
	end
	local p = plat(src)
	local r = {
		id = nextReport, at = now, title = title, state = "new",
		by = { name = nameOf(src), key = key }, msgs = { { from = "player", name = nameOf(src), text = text, at = now } },
		pos = p and p.pos and { x = p.pos.x, y = p.pos.y, z = p.pos.z } or nil,
	}
	nextReport += 1
	lastReport[src] = now
	table.insert(reports, r)
	saveReports()
	for _, id in ipairs(staffWithReports()) do
		notice(id, "New report #" .. r.id .. " from " .. r.by.name .. ": " .. text:sub(1, 80))
		net.emit(id, "braxis:nui", { action = "badge", data = { reports = repCounts() } })
	end
	return true, "Report #" .. r.id .. " sent. Staff will look at it soon."
end
P.reply = function(src, a)
	local r = findReport(a.id)
	if not r or r.by.key ~= keyOf(src) then
		return false, "No such report."
	end
	if r.state == "solved" then
		return false, "That report is solved: make a new one."
	end
	local text = cleanText(a.text, RC.maxText)
	if text == "" then
		return false, "Write something first."
	end
	table.insert(r.msgs, { from = "player", name = nameOf(src), text = text, at = os.time() })
	saveReports()
	local staff = r.staff and onlineKey(r.staff.key)
	if staff then
		notice(staff, r.by.name .. " answered in report #" .. r.id .. ".")
	end
	return true
end

net.limit("braxis:p", 10, 5000)
net.on("braxis:p", function(src, rid, op, a)
	if type(rid) ~= "number" or type(op) ~= "string" or not P[op] then
		return
	end
	local ok, okv, message = pcall(P[op], src, type(a) == "table" and a or {})
	if not ok then
		print("[braxis] report " .. op .. " failed: " .. tostring(okv))
		okv, message = false, "Something went wrong. It's in the server log."
	end
	net.emit(src, "braxis:reply", rid, { ok = okv == true, message = message })
	pushMine(src)
end)

if RC.command ~= false then
	register_command(RC.command or "report", function(src, args)
		if src == 0 then
			return
		end
		if extReports() then
			return pcall(call, "HEADKNOCKA-REPORTS", "open", src, "player")
		end
		local text = table.concat(args or {}, " ")
		if #text >= (RC.minText or 5) then
			local ok, why = P.create(src, { cat = "Other", text = text })
			return notice(src, why or (ok and "Sent." or "Not sent."))
		end
		net.emit(src, "braxis:pmenu", { cats = RC.categories or { "Player", "Bug", "Help", "Other" } })
		pushMine(src)
	end, { help = "Report a player, a bug, or ask staff for help", usage = "/" .. (RC.command or "report") .. " [text]" })
end

-- Overview
register("dash", "panel", function(src)
	local list, staff = online(), {}
	for _, p in ipairs(list) do
		if may(p.id, "panel") then
			table.insert(staff, { id = p.id, name = nameOf(p.id), rank = rankLabel(p.id) })
		end
	end
	local active, warned = 0, 0
	for _, b in ipairs(bans) do
		if banActive(b) then
			active = active + 1
		end
	end
	local day = os.time() - 86400
	for _, l in pairs(warns) do
		for _, w in ipairs(l) do
			if w.t >= day then
				warned = warned + 1
			end
		end
	end
	local recent = {}
	for i = 1, math.min(8, #logs) do
		recent[i] = logs[i]
	end
	return true, nil, {
		players = #list, maxPlayers = Config.maxPlayers, bans = active, warnings = warned,
		uptime = os.time() - startedAt, staff = staff, logs = recent, samples = samples,
	}
end)

-- Players
register("players.list", "players.view", function(src)
	local out = {}
	for _, p in ipairs(online()) do
		local x = XEL.getPlayer(p.id)
		local key = keyOf(p.id)
		table.insert(out, {
			id = p.id, name = nameOf(p.id), ping = p.ping or 0,
			job = x and x.job and x.job.label or nil, rank = rankLabel(p.id),
			warnings = key and #recentWarnings(key) or 0,
			frozen = core("frozen", src, { target = p.id }) == true,
		})
	end
	table.sort(out, function(a, b) return a.id < b.id end)
	return true, nil, out
end)

register("players.detail", "players.view", function(src, args)
	local t = tonumber(args.target)
	local p = t and plat(t)
	if not p then
		return false, "They left."
	end
	local x = XEL.getPlayer(t)
	local key = keyOf(t)
	local d = {
		id = t, name = nameOf(t), ping = p.ping or 0, rank = rankLabel(t),
		joined = p.online and (os.time() - p.online) or nil,
		canTarget = outranks(src, t),
		frozen = core("frozen", src, { target = t }) == true,
		warnings = key and (warns[key] or {}) or {}, notes = key and (notes[key] or {}) or {}, flags = {},
		ids = may(src, "players.identifiers") and idsOf(t) or nil,
		extra = extraFor(src),
		account = p.name,
	}
	if x and not x.standalone and may(src, "esx.view") then
		local accounts = {}
		for _, a in ipairs({ { "cash", "Cash" }, { "bank", "Bank" }, { "dirty", "Marked bills" } }) do
			table.insert(accounts, { name = a[1], label = a[2], money = x.money and x.money[a[1]] or 0 })
		end
		local items = {}
		local inv = x:getInventory()
		if type(inv) == "table" then
			for _, it in pairs(inv.items or inv) do
				if type(it) == "table" and it.name then
					table.insert(items, { label = it.label or it.name, count = it.count or 1 })
				end
			end
		end
		table.sort(items, function(a, b) return tostring(a.label) < tostring(b.label) end)
		local grade = x.job and x.job.grade or {}
		d.esx = {
			job = x.job and x.job.label or "?", jobName = x.job and x.job.name, grade = grade.level or 0,
			gradeLabel = grade.label or grade.name, accounts = accounts, items = items,
			citizenid = x.citizenid, group = x.group,
		}
	end
	return true, nil, d
end)

register("players.offline", "bans.offline", function()
	local list = {}
	for _, s in pairs(seen) do
		table.insert(list, { key = s.key, name = s.char and (s.char .. " (" .. tostring(s.name) .. ")") or s.name, seen = s.seen })
	end
	table.sort(list, function(a, b) return (a.seen or 0) > (b.seen or 0) end)
	trimList(list, 200)
	return true, nil, list
end)

register("players.note", "players.notes", function(src, args)
	local t = tonumber(args.target)
	local key = t and keyOf(t)
	local text = clean(args.text, 400)
	if not key or not text then
		return false, "Write the note first."
	end
	notes[key] = notes[key] or {}
	table.insert(notes[key], 1, { text = text, by = nameOf(src), t = os.time() })
	trimList(notes[key], Config.keep.notes)
	save("notes", notes)
	log(src, "added a note to", targetLabel(t), text)
	return true, "Note saved."
end)

register("players.warn", "players.warn", function(src, args)
	local t, why = needTarget(src, args)
	if not t then
		return false, why
	end
	local key = keyOf(t)
	local reason = clean(args.reason, 300)
	if not key or not reason then
		return false, "Give a reason."
	end
	warns[key] = warns[key] or {}
	table.insert(warns[key], 1, { reason = reason, by = nameOf(src), t = os.time() })
	trimList(warns[key], Config.keep.warnings)
	save("warns", warns)
	local count = #recentWarnings(key)
	toPage(t, "warned", { reason = reason, by = nameOf(src), count = count, limit = Config.warnings.limit })
	log(src, "warned", targetLabel(t), reason)
	if Config.warnings.limit > 0 and count >= Config.warnings.limit then
		local name = targetLabel(t)
		set_timeout(4000, function()
			kick(t, "Too many warnings: " .. reason)
		end)
		log(0, "kicked", name, count .. " warnings in " .. Config.warnings.days .. " days")
		return true, "Warned. That was warning " .. count .. ", so they are kicked."
	end
	return true, "Warned (" .. count .. " of " .. Config.warnings.limit .. " this week)."
end)

register("players.clearWarnings", "bans.edit", function(src, args)
	local t = tonumber(args.target)
	local key = t and keyOf(t)
	if not key then
		return false, "They left."
	end
	warns[key] = nil
	save("warns", warns)
	log(src, "cleared the warnings of", targetLabel(t))
	return true, "Warnings cleared."
end)

register("players.message", "players.message", function(src, args)
	local t = tonumber(args.target)
	local text = clean(args.text, 300)
	if not t or not plat(t) then
		return false, "They left."
	end
	if not text then
		return false, "Write the message first."
	end
	toPage(t, "staffMessage", { text = text, by = nameOf(src) })
	log(src, "messaged", targetLabel(t), text)
	return true, "Sent."
end)

register("players.kick", "players.kick", function(src, args)
	local t, why = needTarget(src, args)
	if not t then
		return false, why
	end
	local reason = clean(args.reason, 300) or "Kicked by staff"
	local name = targetLabel(t)
	kick(t, "Kicked: " .. reason)
	log(src, "kicked", name, reason)
	return true, "Kicked."
end)

local function staffCommand(src, name, args, done)
	local ok, why = core("staff", src, { name = name, args = args })
	if not ok then
		if why == "not_allowed" then
			return false, "XEL doesn't let your group use /" .. name .. "."
		end
		return false, "Couldn't do it (" .. tostring(why) .. ")."
	end
	return true, done
end

register("players.freeze", "players.freeze", function(src, args)
	local t, why = needTarget(src, args)
	if not t then
		return false, why
	end
	local was = core("frozen", src, { target = t }) == true
	local ok, msg = staffCommand(src, "freeze", { player = t }, was and "Let go." or "Frozen.")
	if ok then
		log(src, was and "unfroze" or "froze", targetLabel(t))
	end
	return ok, msg
end)

register("players.slap", "players.slap", function(src, args)
	local t, why = needTarget(src, args)
	if not t then
		return false, why
	end
	net.emit(t, "braxis:slap")
	log(src, "slapped", targetLabel(t))
	return true, "Slapped."
end)

local lastPos = {} -- staff and players: where they were before a move from here

local function remember(id)
	local p = plat(id)
	if p and p.pos then
		lastPos[id] = { x = p.pos.x, y = p.pos.y, z = p.pos.z }
	end
end

register("players.goto", "players.teleport", function(src, args)
	local t = tonumber(args.target)
	local p = t and plat(t)
	local me = XEL.getPlayer(src)
	if not p or not p.pos then
		return false, "They left."
	end
	if not me then
		return false, "Choose a character first."
	end
	remember(src)
	local ok, why = me:teleport({ x = p.pos.x, y = p.pos.y, z = p.pos.z })
	if ok == false or ok == nil and why then
		return false, "Couldn't go (" .. tostring(why) .. ")."
	end
	log(src, "went to", targetLabel(t))
	return true, "On your way."
end)

register("players.bring", "players.teleport", function(src, args)
	local t, why = needTarget(src, args)
	if not t then
		return false, why
	end
	local x = XEL.getPlayer(t)
	local me = plat(src)
	if not x or not me or not me.pos then
		return false, "They have no character yet."
	end
	remember(t)
	local ok, err = x:teleport({ x = me.pos.x, y = me.pos.y, z = me.pos.z })
	if ok == false or ok == nil and err then
		return false, "Couldn't bring them (" .. tostring(err) .. ")."
	end
	log(src, "brought", targetLabel(t))
	return true, "Brought."
end)

register("players.return", "players.teleport", function(src, args)
	local t, why = needTarget(src, args)
	if not t then
		return false, why
	end
	local back, x = lastPos[t], XEL.getPlayer(t)
	if not back or not x then
		return false, "Nowhere to send them back to."
	end
	lastPos[t] = nil
	x:teleport(back)
	log(src, "sent back", targetLabel(t))
	return true, "Sent back."
end)

register("players.revive", "players.revive", function(src, args)
	local t = tonumber(args.target)
	local x = t and XEL.getPlayer(t)
	if not x then
		return false, "They have no character yet."
	end
	local ok, why = x:revive()
	if ok == false or ok == nil and why then
		return false, "Couldn't revive (" .. tostring(why) .. ")."
	end
	log(src, "revived", targetLabel(t))
	return true, "Revived."
end)

register("players.heal", "players.revive", function(src, args)
	local t = tonumber(args.target)
	local x = t and XEL.getPlayer(t)
	if not x then
		return false, "They have no character yet."
	end
	x:heal()
	x:setMeta("hunger", 100)
	x:setMeta("thirst", 100)
	log(src, "healed", targetLabel(t))
	return true, "Healed, fed and watered."
end)

-- Character and economy
local ACCOUNTS = { cash = true, bank = true, dirty = true }

register("esx.money", "esx.money", function(src, args)
	local t = tonumber(args.target)
	local x = t and XEL.getPlayer(t)
	local amount = math.floor(tonumber(args.amount) or -1)
	if not x then
		return false, "They have no character yet."
	end
	if not ACCOUNTS[args.account] then
		return false, "Pick an account."
	end
	if amount < 0 or (amount == 0 and args.mode ~= "set") then
		return false, "Give an amount."
	end
	local reason = "Staff: " .. nameOf(src)
	local ok, why
	if args.mode == "add" then
		ok, why = x:addMoney(args.account, amount, reason)
	elseif args.mode == "remove" then
		ok, why = x:removeMoney(args.account, amount, reason)
	elseif args.mode == "set" then
		ok, why = x:setMoney(args.account, amount, reason)
	else
		return false, "Pick add, remove or set."
	end
	if not ok then
		return false, "Couldn't change it (" .. tostring(why or "not enough") .. ")."
	end
	log(src, args.mode == "set" and "set the money of" or (args.mode == "add" and "gave money to" or "took money from"), targetLabel(t), args.account .. " $" .. amount)
	return true, "Done."
end)

register("esx.item", "esx.items", function(src, args)
	local t = tonumber(args.target)
	local x = t and XEL.getPlayer(t)
	local name = clean(args.item, 60)
	local count = math.floor(tonumber(args.count) or 0)
	if not x then
		return false, "They have no character yet."
	end
	if not name or count < 1 then
		return false, "Give an item and an amount."
	end
	name = name:lower()
	local ok, why
	if args.mode == "remove" then
		ok, why = x:removeItem(name, count)
	else
		ok, why = x:addItem(name, count)
	end
	if not ok then
		return false, "Couldn't (" .. tostring(why) .. ")."
	end
	log(src, args.mode == "remove" and "took items from" or "gave items to", targetLabel(t), count .. " x " .. name)
	return true, "Done."
end)

register("esx.items", "esx.items", function(src)
	local lists = core("lists", src)
	return true, nil, type(lists) == "table" and lists.items or {}
end)

register("esx.jobs", "esx.job", function(src)
	local lists = core("lists", src)
	return true, nil, type(lists) == "table" and lists.jobs or {}
end)

register("esx.job", "esx.job", function(src, args)
	local t = tonumber(args.target)
	local x = t and XEL.getPlayer(t)
	if not x then
		return false, "They have no character yet."
	end
	local ok, why = x:setJob(tostring(args.job or ""), math.floor(tonumber(args.grade) or 0))
	if not ok then
		return false, "Couldn't set the job (" .. tostring(why) .. ")."
	end
	log(src, "set the job of", targetLabel(t), tostring(args.job) .. " " .. tostring(args.grade))
	return true, "Job set."
end)

register("audit.search", "audit.view", function(src, args)
	local t = tonumber(args.player)
	local x = t and XEL.getPlayer(t)
	if not x then
		return false, "Give the server ID of someone online with a character."
	end
	local account = ACCOUNTS[args.category] and args.category or nil
	local list = x:getTransactions(account, 60) or {}
	local lines = {}
	for _, m in ipairs(list) do
		local sign = (m.delta or 0) >= 0 and "+" or "-"
		table.insert(lines, string.format("%s  %-5s %s$%d  →  $%d  %s", os.date("!%m/%d %I:%M %p", m.at or 0), tostring(m.account), sign, math.abs(m.delta or 0), m.balance or 0, tostring(m.reason or "")))
	end
	return true, "Last " .. #lines .. " money movements of " .. targetLabel(t) .. " (UTC)", { text = #lines > 0 and table.concat(lines, "\n") or "Nothing yet." }
end)

-- Bans
local function durationAllowed(src, hours)
	if hours == 0 then
		return may(src, "bans.perm")
	end
	for _, h in ipairs(Config.durations) do
		if h == hours then
			return may(src, "bans.temp") or may(src, "bans.perm")
		end
	end
	return false
end

register("bans.player", "bans.view", function(src, args)
	local t, why = needTarget(src, args)
	if not t then
		return false, why
	end
	local hours = math.floor(tonumber(args.hours) or -1)
	if not durationAllowed(src, hours) then
		return false, "You can't give a ban that long."
	end
	local reason = clean(args.reason, 300) or "No reason given"
	local ids = idsOf(t)
	if #ids == 0 then
		return false, "Their identifiers aren't known."
	end
	local name = nameOf(t)
	local b = addBan(src, name, ids, reason, hours, "panel")
	kick(t, banText(b))
	log(src, "banned", name .. " [" .. t .. "]", reason .. " · " .. (hours == 0 and "permanent" or (hours .. "h")) .. " · #" .. b.id)
	return true, "Banned (#" .. b.id .. ")."
end)

register("bans.offline", "bans.offline", function(src, args)
	local s = type(args.key) == "string" and seen[args.key]
	if not s then
		return false, "Pick someone from the list."
	end
	local hours = math.floor(tonumber(args.hours) or -1)
	if not durationAllowed(src, hours) then
		return false, "You can't give a ban that long."
	end
	local reason = clean(args.reason, 300) or "No reason given"
	local ids = { s.key }
	if s.fluxer then
		table.insert(ids, s.fluxer)
	end
	if banFor(ids) then
		return false, "They are banned already."
	end
	local b = addBan(src, s.char or s.name, ids, reason, hours, "offline")
	log(src, "banned (offline)", tostring(s.char or s.name), reason .. " · #" .. b.id)
	return true, "Banned (#" .. b.id .. ")."
end)

register("bans.list", "bans.view", function(src, args)
	local q = type(args.q) == "string" and args.q:lower() or ""
	local out = {}
	for _, b in ipairs(bans) do
		local active = banActive(b)
		if args.all or active then
			local hay = (tostring(b.name) .. " " .. tostring(b.reason) .. " " .. tostring(b.by) .. " " .. tostring(b.id) .. " " .. table.concat(b.ids or {}, " ")):lower()
			if q == "" or hay:find(q, 1, true) then
				table.insert(out, {
					id = b.id, name = b.name, reason = b.reason, by = b.by, created = b.created, expires = b.expires,
					active = active, source = b.source, idCount = #(b.ids or {}), tokenCount = 0,
				})
			end
		end
		if #out >= 200 then
			break
		end
	end
	return true, nil, out
end)

local function findBan(id)
	for _, b in ipairs(bans) do
		if b.id == id then
			return b
		end
	end
	return nil
end

register("bans.edit", "bans.edit", function(src, args)
	local b = findBan(tonumber(args.id) or -1)
	if not b then
		return false, "No such ban."
	end
	local reason = clean(args.reason, 300)
	if reason then
		b.reason = reason
	end
	if args.hours ~= nil then
		local hours = math.floor(tonumber(args.hours) or -1)
		if not durationAllowed(src, hours) then
			return false, "You can't give a ban that long."
		end
		b.expires = hours == 0 and 0 or (os.time() + hours * 3600)
	end
	save("bans", bans)
	log(src, "edited ban", "#" .. b.id .. " " .. tostring(b.name), b.reason)
	return true, "Saved."
end)

register("bans.remove", "bans.remove", function(src, args)
	local b = findBan(tonumber(args.id) or -1)
	if not b then
		return false, "No such ban."
	end
	b.active = false
	save("bans", bans)
	log(src, "unbanned", "#" .. b.id .. " " .. tostring(b.name))
	return true, "Unbanned."
end)

-- Server
register("server.announce", "server.announce", function(src, args)
	local text = clean(args.text, 300)
	if not text then
		return false, "Write the announcement first."
	end
	for _, p in ipairs(online()) do
		toPage(p.id, "announce", { text = text, by = nameOf(src) })
	end
	log(src, "announced", nil, text)
	return true, "Sent to everyone."
end)

register("server.bringall", "server.bringall", function(src)
	local me = plat(src)
	if not me or not me.pos then
		return false, "Your position isn't known yet."
	end
	local n = 0
	for _, p in ipairs(online()) do
		if p.id ~= src and outranks(src, p.id) then
			local x = XEL.getPlayer(p.id)
			if x then
				remember(p.id)
				x:teleport({ x = me.pos.x, y = me.pos.y, z = me.pos.z })
				n = n + 1
			end
		end
	end
	log(src, "brought everyone", nil, n .. " players")
	return true, "Brought " .. n .. " player" .. (n == 1 and "" or "s") .. "."
end)

local stoppedHere = {} -- resources stopped from the panel, so they can be started again from it

local function protected(name)
	for _, n in ipairs(Config.protected) do
		if n == name then
			return true
		end
	end
	return false
end

register("server.resources", "server.resources", function()
	-- FasterMP's script API has no list of resources: the ones with commands (commands()), Braxis and
	-- Config.watchResources are listed. Any other name can be typed on the page to start or restart it.
	local out, running = {}, {}
	local function add(name)
		if type(name) == "string" and name ~= "" and not running[name] and not stoppedHere[name] then
			running[name] = true
			table.insert(out, { name = name, state = "started", protected = protected(name) })
		end
	end
	add(resource)
	local ok, list = pcall(commands)
	for _, c in ipairs(ok and type(list) == "table" and list or {}) do
		add(c.resource)
	end
	for _, name in ipairs(Config.watchResources or {}) do
		local _, why = call(name, "__braxis_probe")
		if type(why) == "string" and string.find(why, "provides no", 1, true) then
			add(name)
		end
	end
	for name in pairs(stoppedHere) do
		if not running[name] then
			table.insert(out, { name = name, state = "stopped", protected = protected(name) })
		end
	end
	table.sort(out, function(a, b) return a.name:lower() < b.name:lower() end)
	return true, nil, out
end)

register("server.resource", "server.resources", function(src, args)
	local name = type(args.name) == "string" and args.name or ""
	if not name:match("^[%w_%-%.%[%]]+$") then
		return false, "That isn't a resource name."
	end
	if args.op == "stop" and protected(name) then
		return false, name .. " can't be stopped from the panel."
	end
	if args.op ~= "stop" and args.op ~= "start" and args.op ~= "restart" then
		return false, "Pick start, stop or restart."
	end
	if args.op == "stop" then
		stoppedHere[name] = true
	else
		stoppedHere[name] = nil
	end
	execute(args.op .. " " .. name)
	log(src, args.op .. "ed", name)
	return true, (args.op == "stop" and "Stopping " or args.op == "start" and "Starting " or "Restarting ") .. name .. "."
end)

register("server.world", "server.world", function(src, args)
	if args.set == nil then
		local ok, w = pcall(world.get)
		return true, nil, ok and w or {}
	end
	local ok, why
	if args.set == "time" then
		ok, why = world.set_time(tostring(args.value or ""))
	elseif args.set == "weather" then
		ok, why = world.set_weather(tostring(args.value or ""))
	elseif args.set == "traffic" then
		ok, why = world.set_traffic(math.max(0, math.min(1, tonumber(args.value) or 1)))
	elseif args.set == "people" then
		ok, why = world.set_people(math.max(0, math.min(1, tonumber(args.value) or 1)))
	else
		return false, "Nothing to change."
	end
	if not ok then
		return false, "Couldn't (" .. tostring(why) .. ")."
	end
	log(src, "set the " .. args.set .. " to", tostring(args.value))
	return true, "Done."
end)

-- Logs
register("logs.list", "logs.view", function(src, args)
	local q = type(args.q) == "string" and args.q:lower() or ""
	local out = {}
	for _, l in ipairs(logs) do
		local hay = (tostring(l.actor) .. " " .. tostring(l.action) .. " " .. tostring(l.target or "") .. " " .. tostring(l.detail or "")):lower()
		if q == "" or hay:find(q, 1, true) then
			table.insert(out, l)
			if #out >= 200 then
				break
			end
		end
	end
	return true, nil, out
end)

-- Access: XEL staff groups
register("access.staff", "access.manage", function(src)
	local lists = core("lists", src)
	local groups = type(lists) == "table" and lists.groups or {}
	local ranks = {}
	for _, g in ipairs(groups) do
		table.insert(ranks, { group = g.group, label = g.label, level = groupLevel(g.group) })
	end
	local list = {}
	for _, p in ipairs(online()) do
		local x = XEL.getPlayer(p.id)
		if x then
			table.insert(list, { id = p.id, name = nameOf(p.id), rank = rankLabel(p.id), group = x.group, admin = is_admin(p.id) })
		end
	end
	local all = {}
	for _, p in ipairs(online()) do
		table.insert(all, { id = p.id, name = nameOf(p.id), admin = is_admin(p.id) })
	end
	return true, nil, { players = list, everyone = all, ranks = ranks, myLevel = levelOf(src), perms = Config.ranks, order = Config.order, serverAdmin = is_admin(src) }
end)

register("access.setRank", "access.manage", function(src, args)
	local t = tonumber(args.target)
	local x = t and XEL.getPlayer(t)
	local group = type(args.group) == "string" and args.group or ""
	if not x then
		return false, "They have no character yet."
	end
	local mine, wanted = levelOf(src), groupLevel(group)
	if wanted == 0 then
		return false, "No such group."
	end
	-- Up to your own group (an admin can make admins), only to people below you or yourself.
	if mine < 1000 and (wanted > mine or (t ~= src and not outranks(src, t))) then
		return false, "You can give groups up to your own, to people below you."
	end
	local ok, why = x:setGroup(group)
	if not ok then
		return false, "Couldn't (" .. tostring(why) .. ")."
	end
	if table.find(Config.serverAdminGroups or {}, group) and not is_admin(t) then
		execute("admin add #" .. t)
		log(src, "made server admin (with the group)", targetLabel(t))
	end
	log(src, "set the staff group of", targetLabel(t), group)
	return true, "Group set."
end)

-- FasterMP's own admins (admins.txt): everything in Braxis, F9's tools, the restricted commands.
-- Only someone who is one may give or take it; it is saved to admins.txt by the server.
register("access.serverAdmin", "access.manage", function(src, args)
	if not is_admin(src) then
		return false, "Only a server admin (admins.txt) can give or take server admin."
	end
	local t = tonumber(args.target)
	if not t or not plat(t) then
		return false, "They left."
	end
	local on = args.on == true
	if not on and t == src then
		return false, "You can't take your own server admin here; use the server window."
	end
	if on == is_admin(t) then
		return true, on and "They're already a server admin." or "They aren't a server admin."
	end
	execute((on and "admin add #" or "admin remove #") .. t)
	log(src, on and "made server admin" or "took server admin from", targetLabel(t))
	notice(t, on and "You're now a server admin on " .. Config.serverName .. "." or "Your server admin was removed.")
	return true, on and "Server admin given. It's saved in admins.txt." or "Server admin removed."
end)

register("xel.menu", "panel", function(src)
	local ok, why = core("xelmenu", src)
	if not ok then
		return false, why == "not_allowed" and "Your XEL group can't open its menus." or "XEL isn't ready."
	end
	return true, nil, { close = true }
end)

-- Your own tools. The answer's `data.run` tells your game what to do.
register("tools.toggle", nil, function(src, args)
	local tool = args.tool
	if tool == "noclip" and may(src, "tools.noclip") then
		log(src, args.on and "turned noclip on" or "turned noclip off")
		return true, nil, { run = { kind = "noclip", on = args.on == true } }
	elseif tool == "godmode" and may(src, "tools.godmode") then
		pcall(anticheat.exempt, src, args.on == true)
		log(src, args.on and "turned god mode on" or "turned god mode off")
		return true, nil, { run = { kind = "godmode", on = args.on == true } }
	end
	return false, "You can't use that."
end)

register("tools.waypoint", "tools.teleport", function(src)
	remember(src)
	return true, nil, { run = { kind = "waypoint" } }
end)

register("tools.coords", "tools.teleport", function(src, args)
	local x, y, z = tonumber(args.x), tonumber(args.y), tonumber(args.z)
	if not x or not y or math.abs(x) > 99999 or math.abs(y) > 99999 then
		return false, "Give X and Y."
	end
	remember(src)
	log(src, "went to coordinates", nil, string.format("%.1f, %.1f, %s", x, y, z and string.format("%.1f", z) or "ground"))
	return true, nil, { run = { kind = "coords", x = x, y = y, z = z } }
end)

register("tools.back", "tools.teleport", function(src)
	local back, x = lastPos[src], XEL.getPlayer(src)
	if not back or not x then
		return false, "Nowhere to go back to."
	end
	lastPos[src] = nil
	x:teleport(back)
	return true, "Back where you were."
end)

register("tools.myCoords", "panel", function(src)
	local p = plat(src)
	if not p or not p.pos then
		return false, "Your position isn't known yet."
	end
	return true, nil, { x = p.pos.x, y = p.pos.y, z = p.pos.z, h = p.heading or 0 }
end)

register("tools.spawnVehicle", "tools.vehicles", function(src, args)
	local model = clean(args.model, 40)
	if not model then
		return false, "Type a model."
	end
	local ok, msg = staffCommand(src, "car", { model = model:lower() }, "Spawning " .. model .. ".")
	if ok then
		log(src, "spawned a vehicle", nil, model)
	end
	return ok, msg
end)

register("tools.fixVehicle", "tools.vehicles", function(src)
	return staffCommand(src, "repair", {}, "Repairing.")
end)

register("tools.deleteVehicle", "tools.vehicles", function(src)
	return staffCommand(src, "dv", {}, "Taking it away.")
end)

register("tools.cleanup", "server.cleanup", function(src, args)
	local radius = math.floor(tonumber(args.radius) or 50)
	if radius < 1 or radius > 500 then
		radius = 500
	end
	local ok, msg = staffCommand(src, "dv", { radius = radius }, "Clearing vehicles within " .. radius .. " m.")
	if ok then
		log(src, "cleared vehicles", nil, radius .. " m")
	end
	return ok, msg
end)

register("tools.spectate", "players.spectate", function(src, args)
	local t = tonumber(args.target)
	if t == src then
		return false, "Not yourself."
	end
	if t and not plat(t) then
		return false, "They left."
	end
	if t then
		log(src, "spectated", targetLabel(t))
	end
	return true, nil, { run = { kind = "spectate", target = t } }
end)

---------------------------------------------------------------------------
-- The wire
---------------------------------------------------------------------------
net.limit("braxis:call", 40, 5000)

net.on("braxis:call", function(src, rid, name, args)
	if type(rid) ~= "number" or type(name) ~= "string" then
		return
	end
	args = type(args) == "table" and args or {}
	XEL.thread(function()
		local h = H[name]
		local result
		if not h then
			result = { ok = false, message = "Unknown request." }
		elseif not may(src, "panel") or (h.perm and not may(src, h.perm)) then
			result = { ok = false, message = "You don't have access to that." }
		else
			local ok, okv, message, data = pcall(h.fn, src, args)
			if not ok then
				print("[braxis] " .. name .. " failed: " .. tostring(okv))
				result = { ok = false, message = "Something went wrong. It's in the server log." }
			else
				result = { ok = okv == true, message = message, data = data }
			end
		end
		net.emit(src, "braxis:reply", rid, result)
	end)
end)

local function openFor(src)
	if not may(src, "panel") then
		return false
	end
	local x = XEL.getPlayer(src)
	local key = keyOf(src)
	if key and x and x.fullname and seen[key] then
		seen[key].char = x.fullname
	end
	net.emit(src, "braxis:open", {
		me = { id = src, name = nameOf(src), rank = rankLabel(src) or "Staff" },
		perms = permsOf(src), theme = Config.theme, serverName = Config.serverName, framework = FW.name(), durations = Config.durations,
		warnLimit = Config.warnings.limit, radii = { 25, 50, 100, 250, 500 },
		reports = repCounts(),
	})
	return true
end

for _, name in ipairs(Config.commands or { "ssm", "admin", "braxis" }) do
	register_command(name, function(src)
		if src == 0 then
			return
		end
		if not openFor(src) then
			notice(src, "You are not staff.")
		end
	end, { help = "Open Braxis, the staff panel" })
end

-- /noclip: the same noclip as the Tools page, for staff with tools.noclip.
register_command("noclip", function(src)
	if src == 0 then
		return
	end
	if not may(src, "tools.noclip") then
		return notice(src, "You can't use noclip.")
	end
	net.emit(src, "braxis:noclip")
end, { help = "Staff: noclip on or off (W A S D, Space up, Ctrl down, Shift faster)" })

net.limit("braxis:noclipped", 10, 5000)
net.on("braxis:noclipped", function(src, on)
	if may(src, "tools.noclip") then
		log(src, on == true and "turned noclip on (/noclip)" or "turned noclip off (/noclip)")
	end
end)

net.on("braxis:key", function(src)
	openFor(src)
end)
net.limit("braxis:key", 4, 4000)

-- A day of player counts for the Overview, one every 10 minutes.
set_interval(600000, function()
	table.insert(samples, { t = os.time(), n = #online() })
	while #samples > 144 do
		table.remove(samples, 1)
	end
	save("samples", samples)
end)

-- Seen players get their character's name once they have one.
set_interval(60000, function()
	for _, p in ipairs(online()) do
		local key = keyOf(p.id)
		local x = XEL.getPlayer(p.id)
		if key and seen[key] then
			seen[key].lastId = p.id
			if x and x.fullname then
				seen[key].char = x.fullname
			end
		end
	end
end)

-- Expose a little to other resources on this side.
provide("isBanned", function(identifier)
	return banFor({ tostring(identifier) }) ~= nil
end)
provide("can", function(src, perm)
	return may(tonumber(src) or -1, tostring(perm))
end)

-- Other resources' buttons on a player's page. A resource adds one with
--   call("HEADKNOCKA-BRAXIS", "addPlayerAction", "my-resource", { id = "jail", label = "Jail", icon = "fa-lock", perm = "players.kick" })
-- and provides "braxisAction": provide("braxisAction", function(staff, id, target) return true, "Jailed." end).
-- Braxis checks the permission (perm, default "panel"), logs it, and shows the answer to the staff member.
local extra = {} -- "resource:id" -> {res, id, label, icon, perm}
provide("addPlayerAction", function(res, a)
	if type(res) ~= "string" or type(a) ~= "table" or type(a.id) ~= "string" or type(a.label) ~= "string" then
		return false, "addPlayerAction(resource, {id, label, icon?, perm?})"
	end
	extra[res .. ":" .. a.id] = {
		res = res, id = a.id, label = a.label:sub(1, 24),
		icon = type(a.icon) == "string" and a.icon:match("^fa%-[%w%-]+$") and a.icon or "fa-puzzle-piece",
		perm = type(a.perm) == "string" and a.perm or "panel",
	}
	return true
end)
provide("removePlayerAction", function(res, id)
	extra[tostring(res) .. ":" .. tostring(id)] = nil
	return true
end)

extraFor = function(src)
	local out = {}
	for key, a in pairs(extra) do
		if may(src, a.perm) then
			table.insert(out, { key = key, label = a.label, icon = a.icon })
		end
	end
	table.sort(out, function(a, b) return a.label < b.label end)
	return out
end

register("players.extra", "panel", function(src, args)
	local a = extra[tostring(args.key)]
	local t = tonumber(args.target)
	if not a or not may(src, a.perm) then
		return false, "That button is gone."
	end
	if not t or not plat(t) then
		return false, "They left."
	end
	local ok, okv, message = pcall(call, a.res, "braxisAction", src, a.id, t)
	if not ok or okv == nil then
		return false, a.res .. " didn't answer (" .. tostring(message or okv) .. ")."
	end
	log(src, a.label:lower(), targetLabel(t))
	return okv == true, message
end)

-- A panel action as staff member `src`, for HEADKNOCKA-REPORTS's player buttons: the same checks and
-- staff log as the panel. Runs just after this call; its answer reaches the staff member as a notice.
provide("run", function(src, name, args)
	src = tonumber(src)
	local h = H[tostring(name)]
	if not src or not h then
		return false, "Unknown request."
	end
	if not may(src, "panel") or (h.perm and not may(src, h.perm)) then
		return false, "You don't have access to that."
	end
	args = type(args) == "table" and args or {}
	set_timeout(0, function()
		XEL.thread(function()
			local ok, okv, message, data = pcall(h.fn, src, args)
			if not ok then
				print("[braxis] " .. tostring(name) .. " failed: " .. tostring(okv))
				okv, message = false, "Something went wrong. It's in the server log."
			end
			net.emit(src, "braxis:ran", { ok = okv == true, message = message, data = data })
		end)
	end)
	return true
end)

---------------------------------------------------------------------------
-- Chat commands for moving players: /goto, /bring, /sendback (/return)
-- These take over FasterMP's moderation /goto and /bring (Braxis's name sorts first),
-- so staff move people at once instead of sending an invitation.
---------------------------------------------------------------------------
local function idOf(word)
	local n = tonumber((tostring(word or ""):gsub("^#", "")))
	return n and math.floor(n) or nil
end

local function moveCommand(name, handler, needsId, help, usage)
	register_command(name, function(src, args)
		if src == 0 then
			return
		end
		XEL.thread(function()
			if not may(src, "players.teleport") then
				return notice(src, "You can't move players.")
			end
			local t = idOf(args[1])
			if needsId and not t then
				return notice(src, "Usage: " .. usage)
			end
			local ok, okv, message = pcall(H[handler].fn, src, { target = t or src })
			if not ok then
				print("[braxis] /" .. name .. " failed: " .. tostring(okv))
				return notice(src, "/" .. name .. " failed. It's in the server log.")
			end
			notice(src, message or (okv and "Done." or "Couldn't."))
		end)
	end, { help = help, usage = usage, details = { "id: the player's number (12 or #12), from the player list" } })
end

moveCommand("goto", "players.goto", true, "Staff: go to a player", "/goto <id>")
moveCommand("bring", "players.bring", true, "Staff: bring a player to you", "/bring <id>")
moveCommand("sendback", "players.return", false, "Staff: send a player back where they were before /goto or /bring (no id: yourself)", "/sendback [id]")
moveCommand("return", "players.return", false, "Staff: same as /sendback", "/return [id]")

---------------------------------------------------------------------------
-- Owners and server admins, kept in step with XEL's groups
---------------------------------------------------------------------------
-- Owners: Config.owners plus whoever claimed the city with /claimowner (kept in store.json).
local claimed = store.get("owners") or {}

local function isOwnerAccount(id)
	local mine = {}
	for _, v in ipairs(idsOf(id)) do
		mine[v] = true
	end
	for _, list in ipairs({ Config.owners or {}, claimed }) do
		for _, o in ipairs(list) do
			if mine[tostring(o)] then
				return true
			end
		end
	end
	return false
end

local function settle(x)
	local id = x and x.source
	if not id or not plat(id) then
		return
	end
	if isOwnerAccount(id) then
		if not is_admin(id) then
			execute("admin add #" .. id)
			print("[braxis] owner " .. tostring(x.fullname) .. " (#" .. id .. ") made server admin")
		end
		if x.group ~= "owner" and groupLevel("owner") > 0 then
			x:setGroup("owner")
		end
	elseif table.find(Config.serverAdminGroups or {}, x.group) and not is_admin(id) then
		execute("admin add #" .. id)
		print("[braxis] " .. tostring(x.fullname) .. " (#" .. id .. ", group " .. tostring(x.group) .. ") made server admin")
	end
end

XEL.on("playerLoaded", function(x)
	settle(x)
end)
XEL.on("ready", function()
	for _, x in ipairs(XEL.getPlayers()) do
		settle(x)
	end
end)
-- Standalone: no XEL events, so look at each player as they join.
on("player_joined", function(p)
	set_timeout(3000, function()
		if p and plat(p.id) and not FW.xel() then
			settle(XEL.getPlayer(p.id))
		end
	end)
end)

-- /claimowner: once, ever. The first XEL admin (or server admin) to type it becomes the city's
-- owner: XEL owner group + FasterMP server admin, kept for their account on every join.
-- After that it's locked; more owners are given on the Access page or in Config.owners.
register_command("claimowner", function(src)
	if src == 0 then
		return
	end
	XEL.thread(function()
		local x = XEL.getPlayer(src)
		if store.get("ownerClaimed") then
			return notice(src, "The city already has its owner.")
		end
		if not x then
			return notice(src, "Choose a character first.")
		end
		if not (is_admin(src) or groupLevel(x.group) >= groupLevel("admin")) then
			return notice(src, "Only an admin can claim the city.")
		end
		local ids = idsOf(src)
		if #ids == 0 then
			return notice(src, "Your account couldn't be read. Try again in a moment.")
		end
		for _, v in ipairs(ids) do
			table.insert(claimed, v)
		end
		pcall(store.set, "owners", claimed)
		pcall(store.set, "ownerClaimed", { by = ids[1], name = x.fullname, at = os.time() })
		settle(x)
		log(src, "claimed the city as owner", targetLabel(src))
		notice(src, "You're the owner of " .. Config.serverName .. ": owner group and server admin, on every join.")
	end)
end, { help = "Once: the first admin to type it becomes the city's owner", usage = "/claimowner" })
