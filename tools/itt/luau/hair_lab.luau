-- Hair lab: collect freshly generated hair models, name them, and fit each on an R15 test rig in a row.
-- {{rename}} = "prompt fragment=NewName;fragment2=Name2"  (matches Workspace models whose name contains the fragment)
-- {{show}}   = comma list of hair names (in Workspace.ITT_Hair) to put on rigs, in order.
-- Rigs are placed along +X at z=40, facing -Z; camera for a front view: from (x, 5, 31) looking at (x, 4.6, 40).
local Players = game:GetService("Players")
local hairFolder = workspace:FindFirstChild("ITT_Hair") or Instance.new("Folder")
hairFolder.Name = "ITT_Hair"; hairFolder.Parent = workspace
for pair in string.gmatch("{{rename}}", "[^;]+") do
	local frag, newName = pair:match("^(.-)=(.+)$")
	if frag then
		for _, c in ipairs(workspace:GetChildren()) do
			if c:IsA("Model") and c.Name:find(frag, 1, true) then
				c.Name = newName
				for _, d in ipairs(c:GetDescendants()) do if d:IsA("BasePart") then d.Anchored = true end end
				c.Parent = hairFolder
			end
		end
	end
end
local lab = workspace:FindFirstChild("ITT_HairLab") or Instance.new("Folder")
lab.Name = "ITT_HairLab"; lab.Parent = workspace
lab:ClearAllChildren()
local x, out = 0, {}
for name in string.gmatch("{{show}}", "[^,]+") do
	local src = hairFolder:FindFirstChild(name)
	if not src then table.insert(out, name .. ": missing") continue end
	local d = Instance.new("HumanoidDescription")
	local skin = Color3.fromRGB(234, 196, 160)
	d.HeadColor = skin; d.LeftArmColor = skin; d.RightArmColor = skin
	d.TorsoColor = Color3.fromRGB(120, 140, 170); d.LeftLegColor = Color3.fromRGB(45, 55, 80); d.RightLegColor = d.LeftLegColor
	local rig = Players:CreateHumanoidModelFromDescriptionAsync(d, Enum.HumanoidRigType.R15)
	rig.Name = "Lab_" .. name
	rig.HumanoidRootPart.Anchored = true
	rig:PivotTo(CFrame.new(x, 3.2, 40))
	rig.Parent = lab
	local mp = src:FindFirstChildWhichIsA("MeshPart", true)
	local h = mp:Clone()
	h.Anchored = false; h.CanCollide = false; h.Massless = true; h.Name = "Hair"
	local head = rig.Head
	-- seat: hair bottom of front fringe ~ at eye-brow level; use bbox: top of hair = head top + 8% of hair height
	local k = math.max(1, (head.Size.X * 1.06) / math.max(h.Size.X, h.Size.Z * 0.95))
	h.Size = h.Size * k
	h.CFrame = CFrame.new(head.Position.X, head.Position.Y + head.Size.Y * 0.18 + (h.Size.Y - 1.4) * 0.25, head.Position.Z + 0.02)
	local w = Instance.new("WeldConstraint"); w.Part0 = head; w.Part1 = h; w.Parent = h
	h.Parent = rig
	table.insert(out, string.format("%s at x=%d size=%s", name, x, tostring(mp.Size)))
	x += 4
end
return table.concat(out, "\n")
