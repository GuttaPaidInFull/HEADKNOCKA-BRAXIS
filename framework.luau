-- Braxis's one way to a framework. Loaded after xel.luau and config.luau, before server.luau.
--
-- With XEL (xel_core running) everything goes to XEL as before: characters, groups, money, items, jobs.
-- Without it (or with Config.framework = "none") Braxis runs on FasterMP alone:
--   * staff ranks are kept by Braxis (Config.standaloneGroups), given on the Access page;
--   * go to, bring, send back, revive, heal and freeze are done in the player's own game
--     (teleport.to, health.revive, health.set, ped.set) and repair with car.repair;
--   * the character parts (money, items, jobs, the economy page) and car spawning are off.
-- To put another framework under Braxis, give FW.xel's place to your own check and fill in the
-- functions below the same way: nothing in server.luau talks to a framework except through here.

FW = {}

local orig = { getPlayer = XEL.getPlayer, getPlayers = XEL.getPlayers, thread = XEL.thread }

-- Whether XEL runs now. Asked each time (cheap), so the start order of resources doesn't matter.
function FW.xel()
	local mode = Config.framework or "auto"
	if mode == "none" then
		return false
	end
	local _, why = call("xel_core", "__braxis_probe")
	return type(why) == "string" and string.find(why, "provides no", 1, true) ~= nil
end

function FW.name()
	return FW.xel() and "XEL 1.0" or "Standalone"
end

---------------------------------------------------------------------------
-- Standalone: ranks and players
---------------------------------------------------------------------------
local ranks = store.get("standaloneRanks") or {} -- player key -> group
local frozen = {} -- server id -> true

local function sgroups()
	local out = {}
	for _, g in ipairs(Config.standaloneGroups or {}) do
		out[g.group] = { label = g.label, level = g.level }
	end
	return out
end

function FW.groups()
	if FW.xel() then
		return XEL.shared and XEL.shared.groups or {}
	end
	return sgroups()
end

local function level(group)
	local g = sgroups()[group or ""]
	return g and g.level or 0
end

local function off()
	return false, "needs a framework (XEL)"
end

local function standalonePlayer(src)
	local ok, p = pcall(player, src)
	if not ok or not p then
		return nil
	end
	local x = { source = src, fullname = p.name, citizenid = p.key, group = ranks[p.key] or "user", standalone = true }
	function x:isAtLeast(group)
		return level(self.group) >= level(group)
	end
	function x:can()
		return false
	end
	function x:teleport(pos)
		net.emit(src, "braxis:fw", "tp", { x = pos.x, y = pos.y, z = pos.z })
		return true
	end
	function x:revive()
		net.emit(src, "braxis:fw", "revive")
		return true
	end
	function x:heal()
		net.emit(src, "braxis:fw", "heal")
		return true
	end
	function x:setMeta()
		return true
	end
	function x:setGroup(group)
		if group ~= "user" and level(group) == 0 then
			return false, "no such group"
		end
		ranks[p.key] = group ~= "user" and group or nil
		store.set("standaloneRanks", ranks)
		self.group = group
		return true
	end
	x.addMoney, x.removeMoney, x.setMoney, x.addItem, x.removeItem, x.setJob = off, off, off, off, off, off
	function x:getInventory()
		return {}
	end
	function x:getTransactions()
		return {}
	end
	return x
end

XEL.getPlayer = function(src)
	if FW.xel() then
		return orig.getPlayer(src)
	end
	return standalonePlayer(src)
end

XEL.getPlayers = function()
	if FW.xel() then
		return orig.getPlayers()
	end
	local out = {}
	for _, p in ipairs(players()) do
		local x = standalonePlayer(p.id)
		if x then
			table.insert(out, x)
		end
	end
	return out
end

XEL.thread = function(fn, ...)
	if FW.xel() then
		return orig.thread(fn, ...)
	end
	local ok, err = coroutine.resume(coroutine.create(fn), ...)
	if not ok then
		print("[braxis] " .. tostring(err))
	end
end

-- Whether the character parts (money, items, jobs) are there.
function FW.characters()
	return FW.xel()
end

---------------------------------------------------------------------------
-- What xel_core's hook does (xel_core/server/braxis.luau), done here without it
---------------------------------------------------------------------------
local function rankOf(id)
	if is_admin(id) then
		return 1000
	end
	local ok, p = pcall(player, id)
	return ok and p and level(ranks[p.key]) or 0
end

function FW.core(op, src, args)
	args = type(args) == "table" and args or {}
	if op == "outranks" then
		return rankOf(src) > rankOf(tonumber(args.target) or -1)
	elseif op == "frozen" then
		return frozen[tonumber(args.target) or -1] == true
	elseif op == "staff" then
		local a = type(args.args) == "table" and args.args or {}
		if args.name == "freeze" then
			local t = tonumber(a.player)
			if not t then
				return nil, "no player"
			end
			frozen[t] = not frozen[t] or nil
			net.emit(t, "braxis:fw", "freeze", frozen[t] == true)
			return true
		elseif args.name == "repair" then
			net.emit(src, "braxis:fw", "repair")
			return true
		end
		return nil, "needs XEL"
	elseif op == "lists" then
		local groups = {}
		for _, g in ipairs(Config.standaloneGroups or {}) do
			table.insert(groups, { group = g.group, label = g.label })
		end
		return { groups = groups, items = {}, jobs = {} }
	end
	return nil, "XEL isn't running"
end

on("player_left", function(p)
	if p then
		frozen[p.id] = nil
	end
end)
