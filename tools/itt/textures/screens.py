"""Screen, sign and paper textures for props (Roblox-UI look: rounded panels, chunky type).

python tools/itt/textures/screens.py            -> writes every default into assets/props/textures/
python tools/itt/textures/screens.py tokens 2,817,440 -> one terminal screen with a different token total
Each texture is a function, so Codex can regenerate any of them with different words or numbers:
    from screens import terminal; terminal(tokens="9,999,999", jobs=[...]).save(...)
Fonts are OFL (assets/fonts).
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "assets" / "props" / "textures"
FONTS = ROOT / "assets" / "fonts"


def font(size, kind="fredoka", weight=b"Bold"):
    if kind == "fredoka":
        f = ImageFont.truetype(str(FONTS / "Fredoka-var.ttf"), size)
        try:
            f.set_variation_by_name(weight)
        except Exception:
            pass
        return f
    return ImageFont.truetype(str(FONTS / ("Montserrat-900.ttf" if kind == "black" else "Montserrat-Bold.ttf")), size)


INK = "#1d2333"
PANEL = "#2a3247"
PANEL2 = "#364061"
CREAM = "#fff6e4"
GREEN = "#3ccf6e"
RED = "#ff4f5e"
BLUE = "#3a8dff"
YELLOW = "#ffcc37"
ORANGE = "#f1843a"


def centered(d, box, text, f, fill):
    x0, y0, x1, y1 = box
    l, t, r, b = d.textbbox((0, 0), text, font=f)
    d.text((x0 + (x1 - x0 - (r - l)) / 2 - l, y0 + (y1 - y0 - (b - t)) / 2 - t), text, font=f, fill=fill)


def fit_font(d, text, maxw, size, kind="fredoka"):
    while size > 10:
        f = font(size, kind)
        l, t, r, b = d.textbbox((0, 0), text, font=f)
        if r - l <= maxw:
            return f
        size -= 4
    return font(size, kind)


def panel(d, box, fill, r=22, outline=None, w=0):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=w)


def terminal(tokens="1,284,019", title="AGENT TERMINAL", order="SPAWN 40 AGENTS", jobs=None, w=1600, h=1000):
    """Upper terminal: order line, parallel job cards, token counter (episode 007 shots 3, 19)."""
    jobs = jobs or [("#0001", "FIX DOOR", "STUCK", RED), ("#0002", "REMOVE DOOR", "DONE", GREEN),
                    ("#0003", "BUILD 2ND DOOR", "RUNNING", BLUE), ("#0004", "REDESIGN BUILDING", "RUNNING", BLUE),
                    ("#0005", "ADD DOORS", "x600", ORANGE), ("#0006", "MEETING", "QUEUED", "#8a93ad")]
    im = Image.new("RGB", (w, h), INK)
    d = ImageDraw.Draw(im)
    panel(d, (30, 30, w - 30, 140), PANEL)
    d.text((70, 52), title, font=font(64), fill=CREAM)
    for i, c in enumerate((RED, YELLOW, GREEN)):
        d.ellipse((w - 230 + i * 60, 66, w - 190 + i * 60, 106), fill=c)
    panel(d, (30, 170, w - 30, 290), "#13182a", outline=GREEN, w=4)
    d.text((70, 196), "> " + order, font=font(62), fill=GREEN)
    cw, chh = (w - 90) // 2, 120
    for i, (jid, name, state, col) in enumerate(jobs[:6]):
        x = 30 + (i % 2) * (cw + 30)
        y = 320 + (i // 2) * (chh + 22)
        panel(d, (x, y, x + cw, y + chh), PANEL2)
        d.rounded_rectangle((x, y, x + 18, y + chh), radius=8, fill=col)
        d.text((x + 44, y + 16), jid, font=font(34, weight=b"Medium"), fill="#aab3cc")
        d.text((x + 44, y + 54), name, font=fit_font(d, name, cw - 300, 50), fill=CREAM)
        pf = font(38)
        l, t, r, b = d.textbbox((0, 0), state, font=pf)
        panel(d, (x + cw - (r - l) - 70, y + 36, x + cw - 24, y + 88), col, r=26)
        d.text((x + cw - (r - l) - 47, y + 41), state, font=pf, fill=INK)
    panel(d, (30, h - 170, w - 30, h - 30), "#13182a")
    d.text((70, h - 150), "TOKENS", font=font(48, weight=b"Medium"), fill="#aab3cc")
    centered(d, (300, h - 170, w - 30, h - 30), tokens, font(110), YELLOW)
    return im


def big_button_screen(label="SUBMIT FIX", sub="Door #0001", col=GREEN, w=1200, h=800):
    """Tablet / monitor screen with one big Roblox-style button (shots 15, 16)."""
    im = Image.new("RGB", (w, h), "#eef2f8")
    d = ImageDraw.Draw(im)
    panel(d, (0, 0, w, 120), PANEL, r=0)
    d.text((40, 30), sub, font=font(56, weight=b"Medium"), fill=CREAM)
    bx = (120, 260, w - 120, h - 180)
    panel(d, (bx[0], bx[1] + 22, bx[2], bx[3] + 22), "#1f8f4a" if col == GREEN else "#333", r=60)
    panel(d, bx, col, r=60)
    centered(d, bx, label, fit_font(d, label, bx[2] - bx[0] - 120, 150), "white")
    return im


def door_cards(label="APPLY TO ALL", n_cols=8, n_rows=4, lit=None, w=1600, h=1000):
    """Lower monitor: grid of door cards lighting up (shot 16). lit = number of lit cards (default all)."""
    im = Image.new("RGB", (w, h), INK)
    d = ImageDraw.Draw(im)
    panel(d, (30, 30, w - 30, 170), GREEN)
    centered(d, (30, 30, w - 30, 170), label, font(96), "white")
    total = n_cols * n_rows
    lit = total if lit is None else lit
    gw, gh = (w - 60) / n_cols, (h - 230) / n_rows
    for i in range(total):
        cx, cy = 30 + (i % n_cols) * gw, 200 + (i // n_cols) * gh
        on = i < lit
        panel(d, (cx + 8, cy + 8, cx + gw - 8, cy + gh - 8), "#2e7d4f" if on else PANEL2, r=14)
        # tiny door icon
        dx, dy = cx + gw / 2, cy + gh / 2
        d.rounded_rectangle((dx - 22, dy - 40, dx + 22, dy + 40), radius=4, fill="#c07a3e" if on else "#5b6480")
        d.ellipse((dx + 8, dy - 4, dx + 16, dy + 4), fill=YELLOW)
        if on:
            tx, ty = cx + gw - 40, cy + 30
            d.line((tx - 12, ty, tx - 3, ty + 10, tx + 14, ty - 12), fill="white", width=6, joint="curve")
    return im


def receipt(lines=None, total="$840.00", w=600, h=1800):
    """Long paper receipt (shot 12). The total sits in the upper part so it clears the caption lane."""
    lines = lines or [("MEETING ROOM", "$120.00"), ("198 SENIOR AGENTS", "$594.00"), ("AGENDA (1 PAGE)", "$36.00"),
                      ("COFFEE", "$40.00"), ("TOKENS", "$50.00")]
    im = Image.new("RGB", (w, h), "#fbfaf4")
    d = ImageDraw.Draw(im)
    centered(d, (0, 30, w, 110), "RECEIPT", font(64), INK)
    centered(d, (0, 110, w, 160), "Meeting: who fixes the door", font(30, weight=b"Medium"), "#555")
    y = 200
    for a, b in lines:
        d.text((40, y), a, font=font(32, weight=b"Medium"), fill=INK)
        f = font(32, weight=b"Medium")
        l, t, r, bb = d.textbbox((0, 0), b, font=f)
        d.text((w - 40 - (r - l), y), b, font=f, fill=INK)
        y += 56
    d.line((40, y + 10, w - 40, y + 10), fill=INK, width=4)
    centered(d, (0, y + 30, w, y + 110), "TOTAL", font(48), INK)
    centered(d, (0, y + 100, w, y + 260), total, font(130), INK)
    centered(d, (0, y + 280, w, y + 330), "Attendees: 0", font(36, weight=b"Medium"), RED)
    for yy in range(y + 380, h - 40, 60):
        d.line((60, yy, w - 60, yy), fill="#e3e0d6", width=3)
    return im


def sign(text, bg=YELLOW, fg=INK, w=1600, h=500, sub=None, border=None):
    im = Image.new("RGB", (w, h), border or bg)
    d = ImageDraw.Draw(im)
    if border:
        panel(d, (24, 24, w - 24, h - 24), bg, r=40)
    if sub:
        centered(d, (40, 30, w - 40, h * 0.62), text, fit_font(d, text, w - 140, int(h * 0.45)), fg)
        centered(d, (40, h * 0.6, w - 40, h - 40), sub, fit_font(d, sub, w - 140, int(h * 0.2)), fg)
    else:
        centered(d, (40, 30, w - 40, h - 30), text, fit_font(d, text, w - 140, int(h * 0.55)), fg)
    return im


def arrow_sign(text="ENTRANCE", bg=YELLOW, fg=INK, w=1600, h=500):
    im = Image.new("RGB", (w, h), INK)
    d = ImageDraw.Draw(im)
    panel(d, (24, 24, w - 24, h - 24), bg, r=40)
    centered(d, (60, 30, w - 440, h - 30), text, fit_font(d, text, w - 580, int(h * 0.5)), fg)
    x1, cy = w - 110, h / 2
    d.polygon([(x1 - 300, cy - 45), (x1 - 150, cy - 45), (x1 - 150, cy - 120), (x1, cy), (x1 - 150, cy + 120),
               (x1 - 150, cy + 45), (x1 - 300, cy + 45)], fill=fg)
    return im


def badge(title="SENIOR AGENT", number="047", w=1000, h=640):
    im = Image.new("RGB", (w, h), "#f4f4ee")
    d = ImageDraw.Draw(im)
    panel(d, (0, 0, w, 190), "#1d2a44", r=0)
    centered(d, (0, 0, w, 190), title, fit_font(d, title, w - 100, 110), YELLOW)
    d.rounded_rectangle((60, 240, 360, 580), radius=30, fill="#f7c442")
    d.ellipse((130, 300, 290, 460), fill="#e8b23a")
    centered(d, (380, 250, w - 40, 470), number, font(200), "#1d2a44")
    centered(d, (380, 470, w - 40, 590), "In This Town", font(60, weight=b"Medium"), "#56607a")
    return im


def incident_board(value="+4,000%", label="CRIME", w=1400, h=1000):
    im = Image.new("RGB", (w, h), "#1a2238")
    d = ImageDraw.Draw(im)
    panel(d, (30, 30, w - 30, 220), RED)
    centered(d, (30, 30, w - 30, 220), f"{label} REPORT", font(110), "white")
    centered(d, (30, 260, w - 30, 700), value, fit_font(d, value, w - 160, 300), RED)
    # rising bar chart
    hs = [60, 70, 65, 90, 140, 260]
    for i, hh in enumerate(hs):
        x = 140 + i * 190
        d.rounded_rectangle((x, h - 60 - hh, x + 130, h - 60), radius=12, fill=RED if i == len(hs) - 1 else "#58627f")
    return im


def calendar_page(month="JANUARY", year="2027", w=800, h=1000):
    im = Image.new("RGB", (w, h), "#fffdf7")
    d = ImageDraw.Draw(im)
    panel(d, (0, 0, w, 230), RED, r=0)
    for x in (180, w - 180):
        d.ellipse((x - 26, 20, x + 26, 72), fill="#7a1d26")
    centered(d, (0, 70, w, 210), month, fit_font(d, month, w - 80, 120), "white")
    centered(d, (0, 240, w, 300), year, font(44, weight=b"Medium"), "#888")
    cw, chh = (w - 80) / 7, (h - 360) / 5
    for i in range(35):
        x, y = 40 + (i % 7) * cw, 330 + (i // 7) * chh
        d.rounded_rectangle((x + 6, y + 6, x + cw - 6, y + chh - 6), radius=10, fill="#f1ede2")
        if i < 31:
            d.text((x + 16, y + 12), str(i + 1), font=font(34, weight=b"Medium"), fill="#555")
    return im


def letter(title="RESIGNATION", body=("Dear xQc,", "I would like to resign.", "", "Agent 47"), w=850, h=1100):
    im = Image.new("RGB", (w, h), "#fffefa")
    d = ImageDraw.Draw(im)
    centered(d, (0, 60, w, 200), title, fit_font(d, title, w - 120, 110), INK)
    y = 280
    for line in body:
        d.text((90, y), line, font=font(52, weight=b"Medium"), fill=INK)
        y += 90
    for yy in range(y + 40, h - 80, 70):
        d.line((90, yy, w - 90, yy), fill="#dcdcd4", width=6)
    return im


def clipboard_sheet(title="INVESTIGATION", rows=("Can Agent 47 leave?", "[ ] yes", "[ ] no", "[x] needs more agents"),
                    w=800, h=1000):
    im = Image.new("RGB", (w, h), "#fffefa")
    d = ImageDraw.Draw(im)
    panel(d, (40, 40, w - 40, 180), "#1d2a44")
    centered(d, (40, 40, w - 40, 180), title, fit_font(d, title, w - 160, 90), "white")
    y = 240
    for r in rows:
        d.text((70, y), r, font=fit_font(d, r, w - 140, 54), fill=INK)
        y += 110
    return im


def live_overlay(name="SomeOtherStreamer", w=1600, h=900):
    """Transparent overlay for a 'watching another streamer' window: LIVE pill + name bar (shot 27)."""
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((4, 4, w - 4, h - 4), radius=24, outline="#9146ff", width=10)
    panel(d, (40, 40, 240, 120), RED, r=40)
    centered(d, (40, 40, 240, 120), "LIVE", font(56), "white")
    panel(d, (40, h - 140, 40 + 60 + len(name) * 34, h - 40), (20, 22, 34, 220), r=30)
    d.text((80, h - 128), name, font=font(60, weight=b"Medium"), fill="white")
    return im


DEFAULTS = {
    "screen_terminal_orders": lambda: terminal(),
    "screen_terminal_spawn3000": lambda: terminal(tokens="48,113,902", order="SPAWN 3,000 AGENTS (HALF: COMMIT CRIMES)",
                                                  jobs=[("#3001", "POLICE", "x1,500", BLUE), ("#3002", "BURGLARS", "x1,500", RED),
                                                        ("#3003", "TEST CRIME", "RUNNING", ORANGE), ("#3004", "TEST POLICE", "RUNNING", BLUE),
                                                        ("#3005", "FIX DOOR", "STUCK", RED), ("#3006", "MEETING", "CANCELLED", "#8a93ad")]),
    "screen_terminal_investigate": lambda: terminal(tokens="51,770,045", order="SPAWN 50 AGENTS: INVESTIGATE RESIGNATION",
                                                    jobs=[("#5001", "READ LETTER", "RUNNING", BLUE), ("#5002", "READ LETTER", "UPSIDE DOWN", ORANGE),
                                                          ("#5003", "FORM COMMITTEE", "QUEUED", "#8a93ad"), ("#5004", "FIX DOOR", "STUCK", RED),
                                                          ("#5005", "ESTIMATE", "6 MONTHS", YELLOW), ("#5006", "APPROVE?", "PENDING", "#8a93ad")]),
    "screen_submit_fix": lambda: big_button_screen("SUBMIT FIX", "Door #0001: unlocked"),
    "screen_redesign": lambda: big_button_screen("REDESIGN", "Building: Service Office", col=BLUE),
    "screen_swarm": lambda: big_button_screen("SPAWN AGENTS", "Swarm control", col=RED),
    "screen_apply_all": lambda: door_cards(),
    "screen_apply_all_half": lambda: door_cards(lit=14),
    "receipt_840": lambda: receipt(),
    "sign_parody": lambda: sign("FICTIONAL PARODY", bg="#fff6e4", fg=INK, w=1600, h=360, border=INK),
    "sign_entrance_arrow": lambda: arrow_sign(),
    "sign_senior_badge": lambda: badge(),
    "sign_crime_board": lambda: incident_board(),
    "sign_police_line": lambda: sign("POLICE LINE  DO NOT CROSS", bg=YELLOW, fg=INK, w=2400, h=300),
    "paper_resignation": lambda: letter(),
    "paper_clipboard": lambda: clipboard_sheet(),
    "paper_agenda": lambda: clipboard_sheet("AGENDA", ("1. Who fixes the door?", "2. Snacks", "3. Next meeting")),
    "overlay_live_stream": lambda: live_overlay(),
    "label_spawn_agents": lambda: sign("SPAWN AGENTS", bg=INK, fg="white", w=1200, h=300),
    "screen_meeting_agenda": lambda: sign("WHO FIXES THE DOOR?", bg="#eef2f8", fg=INK, w=1600, h=900, sub="Meeting 1 of 1", border=PANEL),
    "screen_game_town": lambda: sign("LIVE: TOWN GAME", bg="#7fc4ff", fg=INK, w=1600, h=900, sub="(swap in a rendered game view)", border="#9146ff"),
}
MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"]
for _i, _m in enumerate(MONTHS):
    DEFAULTS[f"calendar_{_i + 1:02d}_{_m.lower()}"] = (lambda m=_m: calendar_page(m))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) > 2 and sys.argv[1] == "tokens":
        terminal(tokens=sys.argv[2]).save(OUT / f"screen_terminal_tokens_{sys.argv[2].replace(',', '')}.png")
    else:
        for k, fn in DEFAULTS.items():
            fn().save(OUT / f"{k}.png")
        print("wrote", len(DEFAULTS), "textures to", OUT)
