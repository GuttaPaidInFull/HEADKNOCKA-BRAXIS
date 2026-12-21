-- Braxis · the staff member's game: the page, the wire to the server, and the tools that only the
-- player's own game can do (noclip, god mode, a teleport that finds the ground, spectating, a slap).

local waiting = {} -- request number -> NUI reply function
local nextId = 0
local isOpen = false
local tools = { noclip = false, godmode = false }

local function send(action, data)
	SendNUIMessage({ action = action, data = data })
end

local function focus(on)
	SetNuiFocus(on, on)
end

local function ask(name, args, cb)
	nextId = nextId + 1
	waiting[nextId] = cb
	net.emit("braxis:call", nextId, name, args or {})
	-- No answer in 15 seconds: say so rather than leave the page spinning.
	local id = nextId
	set_timeout(15000, function()
		local w = waiting[id]
		if w then
			waiting[id] = nil
			w({ ok = false, message = "The server didn't answer." })
		end
	end)
end

-- What a tool answer asks this game to do.
local function runTool(r)
	if type(r) ~= "table" or type(r.data) ~= "table" or type(r.data.run) ~= "table" then
		return
	end
	local w = r.data.run
	if w.kind == "noclip" then
		tools.noclip = w.on == true
		noclip.set(tools.noclip)
		r.data.on = tools.noclip
	elseif w.kind == "godmode" then
		tools.godmode = w.on == true
		ped.set({ invincible = tools.godmode })
		r.data.on = tools.godmode
	elseif w.kind == "waypoint" then
		local x, y, z = waypoint()
		if not x then
			r.ok, r.message = false, "Set a waypoint on your map first."
			return
		end
		teleport.to(x, y, z or 300, true)
		r.message = "Going to your waypoint."
	elseif w.kind == "coords" then
		if w.z then
			teleport.to(w.x, w.y, w.z, false, { direct = true })
		else
			teleport.to(w.x, w.y, 300, true)
		end
		r.message = "On your way."
	elseif w.kind == "spectate" then
		execute(w.target and ("spectate #" .. tostring(w.target)) or "spectate")
		r.message = w.target and "Spectating. Open the panel again and press Spectate on yourself or /spectate to stop." or "Stopped spectating."
	end
	r.data.run = nil
end

-- Standalone (no framework): what the server asks this game to do to its own player.
net.on("braxis:fw", function(op, a)
	if op == "tp" and type(a) == "table" and tonumber(a.x) then
		pcall(teleport.to, a.x, a.y, a.z, true, { direct = true })
	elseif op == "revive" then
		pcall(health.revive)
	elseif op == "heal" then
		pcall(health.set, 100000)
	elseif op == "freeze" then
		pcall(ped.set, { frozen = a == true })
		pcall(ui.notify, a == true and "Staff froze you." or "Staff let you go.", 3000)
	elseif op == "repair" then
		local ok, done, why = pcall(car.repair)
		if ok and done == false and why then
			pcall(ui.notify, "Repair: " .. tostring(why), 3000)
		end
	end
end)

-- An action another resource asked for (HEADKNOCKA-REPORTS): do its part here and say how it went.
net.on("braxis:ran", function(r)
	if type(r) ~= "table" then
		return
	end
	runTool(r)
	if r.message then
		pcall(ui.notify, (r.ok and "" or "Braxis: ") .. tostring(r.message), 4000)
	end
end)

net.on("braxis:reply", function(id, result)
	local cb = waiting[id]
	if not cb then
		return
	end
	waiting[id] = nil
	cb(result)
end)

net.on("braxis:open", function(data)
	if type(data) ~= "table" then
		return
	end
	data.tools = tools
	isOpen = true
	send("open", data)
	focus(true)
end)

net.on("braxis:nui", function(m)
	if type(m) == "table" and type(m.action) == "string" then
		send(m.action, m.data)
	end
end)

-- /noclip (the server checked the staff member may).
net.on("braxis:noclip", function()
	local now
	if type(noclip.on) == "function" then
		now = noclip.on() == true
	else
		now = tools.noclip
	end
	local on = not now
	tools.noclip = on
	noclip.set(on)
	ui.notify(on and "Noclip on: W A S D, Space up, Ctrl down, Shift faster. /noclip again to stop." or "Noclip off.", 3500)
	net.emit("braxis:noclipped", on)
	send("tools", { noclip = tools.noclip, godmode = tools.godmode }) -- keeps the Tools page's switch right
end)

net.on("braxis:slap", function()
	local h = math.rad(math.random(0, 359))
	ped.ragdoll(1600, { push = { x = math.cos(h) * 7, y = math.sin(h) * 7, z = 4 } })
end)

RegisterNUICallback("call", function(data, cb)
	if type(data) ~= "table" or type(data.name) ~= "string" then
		return cb({ ok = false, message = "Bad request." })
	end
	ask(data.name, data.args, function(r)
		if type(r) == "table" and type(r.data) == "table" and r.data.close then
			isOpen = false
			focus(false)
			send("close")
		end
		cb(r)
	end)
end)

RegisterNUICallback("tool", function(data, cb)
	if type(data) ~= "table" or type(data.name) ~= "string" then
		return cb({ ok = false, message = "Bad request." })
	end
	local args = type(data.args) == "table" and data.args or {}
	if data.name == "toggle" then
		args.on = not tools[args.tool]
	elseif data.name == "spectate" and args.target == nil then
		args.target = nil
	end
	ask("tools." .. data.name, args, function(r)
		local ok, err = pcall(runTool, r)
		if not ok then
			r = { ok = false, message = "Your game couldn't do that: " .. tostring(err) }
		end
		if type(r) == "table" and type(r.data) == "table" and data.name == "spectate" and r.ok then
			isOpen = false
			focus(false)
			send("close")
		end
		cb(r)
	end)
end)

-- Players: Braxis's own report menu (/report).
local pmenu = false
net.on("braxis:pmenu", function(d)
	pmenu = true
	send("pmenu", d)
	focus(true)
end)
net.on("braxis:pmine", function(list)
	send("pmine", list)
end)
RegisterNUICallback("p", function(data, cb)
	if type(data) ~= "table" or type(data.op) ~= "string" then
		return cb({ ok = false, message = "Bad request." })
	end
	nextId = nextId + 1
	waiting[nextId] = cb
	net.emit("braxis:p", nextId, data.op, data.args or {})
end)
RegisterNUICallback("pclose", function(_, cb)
	pmenu = false
	if not isOpen then
		focus(false)
	end
	cb({ ok = true })
end)

RegisterNUICallback("close", function(_, cb)
	isOpen = false
	focus(false)
	cb({ ok = true })
end)

-- The open key, for staff only: the server decides.
local key = "home"
local keyOk = type(input) == "table" and type(input.has_key) == "function" and input.has_key(key)
on("tick", function()
	if not keyOk or isOpen or (type(input.overlay_busy) == "function" and input.overlay_busy()) then
		return
	end
	if input.pressed(key) then
		net.emit("braxis:key")
	end
end)

on("resource_stopping", function()
	if tools.noclip then
		noclip.set(false)
	end
	if tools.godmode then
		ped.set(nil)
	end
	if isOpen then
		focus(false)
	end
end)
