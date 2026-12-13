-- Serialise Roblox animations (KeyframeSequence) to JSON, paged (Studio caps results at 100k chars).
-- {{ids}} = comma-separated asset ids, {{page}} = page index (0 computes and caches).
-- Returns "<pages>\n<chunk>". Only body joints (R15 + R6 part names) are kept.
-- Output JSON: { [id] = { name, loop, priority, length, keyframes = { {t, name, markers, poses = { [part] = {x,y,z, qx,qy,qz,qw, style, dir, w} } } } } }
-- NOTE: never Destroy() returned clips: AnimationClipProvider caches them for the session.
local ACP = game:GetService("AnimationClipProvider")
local Http = game:GetService("HttpService")
local BODY = {}
for _, n in ipairs({"HumanoidRootPart","LowerTorso","UpperTorso","Head","LeftUpperArm","LeftLowerArm","LeftHand","RightUpperArm","RightLowerArm","RightHand",
	"LeftUpperLeg","LeftLowerLeg","LeftFoot","RightUpperLeg","RightLowerLeg","RightFoot","Torso","Left Arm","Right Arm","Left Leg","Right Leg"}) do BODY[n] = true end
local CHUNK = 90000
local key = "{{ids}}"
_G.__itt_anim = _G.__itt_anim or {}
local page = tonumber("{{page}}") or 0
if page == 0 or not _G.__itt_anim[key] then
	local function r(x) return math.floor(x * 100000 + 0.5) / 100000 end
	local out = {}
	for id in string.gmatch(key, "%d+") do
		local ok, ks = pcall(function() return ACP:GetAnimationClipAsync("rbxassetid://" .. id) end)
		if ok and ks and not ks:IsA("KeyframeSequence") then
			out[id] = { error = "unsupported class " .. ks.ClassName }
		elseif not ok or not ks then
			out[id] = { error = tostring(ks) }
		else
			local frames = {}
			for _, kf in ipairs(ks:GetKeyframes()) do
				local poses = {}
				for _, p in ipairs(kf:GetDescendants()) do
					if p:IsA("Pose") and BODY[p.Name] then
						local c = p.CFrame
						local ax, angle = c:ToAxisAngle()
						if angle ~= angle or ax.X ~= ax.X or math.abs(angle) < 1e-9 then ax = Vector3.new(0, 0, 0); angle = 0 end
						local s = math.sin(angle / 2)
						poses[p.Name] = { r(c.X), r(c.Y), r(c.Z), r(ax.X * s), r(ax.Y * s), r(ax.Z * s), r(math.cos(angle / 2)),
							p.EasingStyle.Name, p.EasingDirection.Name, r(p.Weight) }
					end
				end
				local markers = {}
				for _, m in ipairs(kf:GetMarkers()) do table.insert(markers, m.Name .. "=" .. m.Value) end
				table.insert(frames, { t = r(kf.Time), name = kf.Name, poses = poses, markers = markers })
			end
			table.sort(frames, function(a, b) return a.t < b.t end)
			out[id] = { name = ks.Name, loop = ks.Loop, priority = ks.Priority.Name, length = frames[#frames] and frames[#frames].t or 0, keyframes = frames }
		end
		task.wait()
	end
	_G.__itt_anim[key] = Http:JSONEncode(out)
end
local s = _G.__itt_anim[key]
local pages = math.max(1, math.ceil(#s / CHUNK))
return pages .. "\n" .. string.sub(s, page * CHUNK + 1, (page + 1) * CHUNK)
