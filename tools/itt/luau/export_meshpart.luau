-- Export an OWNED MeshPart (mesh + colour texture) as OBJ text + raw RGBA (base64), paged for MCP.
-- {{path}} = dot path from game (e.g. Workspace.ITT_Hair.Hair_ChloeBun), {{page}} = page index.
-- Returns "<pages>\n<chunk>". Payload sections:
--   #META {json}\n  OBJ lines (v/vt/vn/f, Roblox Y-up, mesh space)\n  #TEX <w> <h>\n<base64 RGBA>
-- Only works for assets your account/group owns (EditableMesh/EditableImage permission rules).
local AS = game:GetService("AssetService")
local Http = game:GetService("HttpService")
local CHUNK = 90000
local key = "{{path}}"
_G.__itt_mesh = _G.__itt_mesh or {}
local page = tonumber("{{page}}") or 0

local function resolve(path)
	local node = game
	for part in string.gmatch(path, "[^%.]+") do
		if node == game and part:lower() == "workspace" then node = workspace
		else node = node:FindFirstChild(part) end
		if not node then error("not found: " .. path) end
	end
	if not node:IsA("MeshPart") then node = node:FindFirstChildWhichIsA("MeshPart", true) end
	return node
end

local B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
local lut = {}
for i = 1, 64 do lut[i - 1] = string.sub(B64, i, i) end
local function b64(buf)
	local n = buffer.len(buf)
	local out, o = table.create(math.ceil(n / 3)), 0
	for i = 0, n - 1, 3 do
		local a = buffer.readu8(buf, i)
		local b = i + 1 < n and buffer.readu8(buf, i + 1) or 0
		local c = i + 2 < n and buffer.readu8(buf, i + 2) or 0
		local v = a * 65536 + b * 256 + c
		o += 1
		out[o] = lut[bit32.rshift(v, 18)] .. lut[bit32.band(bit32.rshift(v, 12), 63)]
			.. (i + 1 < n and lut[bit32.band(bit32.rshift(v, 6), 63)] or "=")
			.. (i + 2 < n and lut[bit32.band(v, 63)] or "=")
		if o % 200000 == 0 then task.wait() end
	end
	return table.concat(out)
end

if page == 0 or not _G.__itt_mesh[key] then
	local mp = resolve(key)
	local em = AS:CreateEditableMeshAsync(Content.fromUri(mp.MeshId))
	local lines = {}
	local function f(x) return string.format("%.5f", x) end
	local vidx, uvidx, nidx = {}, {}, {}
	local vi, ti, ni = 0, 0, 0
	for _, v in ipairs(em:GetVertices()) do
		local p = em:GetPosition(v)
		vi += 1; vidx[v] = vi
		table.insert(lines, "v " .. f(p.X) .. " " .. f(p.Y) .. " " .. f(p.Z))
	end
	for _, u in ipairs(em:GetUVs()) do
		local t = em:GetUV(u)
		ti += 1; uvidx[u] = ti
		table.insert(lines, "vt " .. f(t.X) .. " " .. f(1 - t.Y))
	end
	for _, nn in ipairs(em:GetNormals()) do
		local d = em:GetNormal(nn)
		ni += 1; nidx[nn] = ni
		table.insert(lines, "vn " .. f(d.X) .. " " .. f(d.Y) .. " " .. f(d.Z))
	end
	task.wait()
	for _, face in ipairs(em:GetFaces()) do
		local vs, us, ns = em:GetFaceVertices(face), em:GetFaceUVs(face), em:GetFaceNormals(face)
		local parts = {}
		for k = 1, #vs do
			parts[k] = vidx[vs[k]] .. "/" .. (us[k] and uvidx[us[k]] or "") .. "/" .. (ns[k] and nidx[ns[k]] or "")
		end
		table.insert(lines, "f " .. table.concat(parts, " "))
	end
	local meta = { name = mp.Name, meshId = mp.MeshId, size = { mp.Size.X, mp.Size.Y, mp.Size.Z }, meshSize = { mp.MeshSize.X, mp.MeshSize.Y, mp.MeshSize.Z } }
	local texId = mp.TextureID
	local sa = mp:FindFirstChildWhichIsA("SurfaceAppearance")
	if sa then texId = sa.ColorMap; meta.surfaceAppearance = true end
	meta.textureId = texId
	local s = "#META " .. Http:JSONEncode(meta) .. "\n" .. table.concat(lines, "\n") .. "\n"
	if texId and texId ~= "" then
		local img = AS:CreateEditableImageAsync(Content.fromUri(texId))
		local w, h = img.Size.X, img.Size.Y
		local px = img:ReadPixelsBuffer(Vector2.zero, img.Size)
		s = s .. "#TEX " .. w .. " " .. h .. "\n" .. b64(px)
	end
	_G.__itt_mesh[key] = s
end
local s = _G.__itt_mesh[key]
local pages = math.max(1, math.ceil(#s / CHUNK))
if page == pages - 1 then _G.__itt_mesh[key] = nil end -- free memory after the last page
return pages .. "\n" .. string.sub(s, page * CHUNK + 1, (page + 1) * CHUNK)
