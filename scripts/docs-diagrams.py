#!/usr/bin/env python3
"""
Diagrams for docs/user-guide (see .claude/skills/user-docs/SKILL.md). Run:
  python3 scripts/docs-diagrams.py docs/user-guide/img/diagrams
Each diagram is a short vertical flow; the step the guide is about is drawn in the primary green.
"""
import html, sys
# Palette from src/components/ui/tokens.ts (light theme): taupe neutrals, primary green for the step in focus.
BG="#ffffff"; BOX="#fbfaf9"; BORDER="#e8e4e3"; TEXT="#1d1816"; MUTED="#5b4f4b"; ARROW="#7c6d67"
PRI="#064d45"; PRI_BG="#e6f2ef"
FONT="Switzer, 'Geist Variable', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"

def diagram(name, title, steps, focus, out):
    # Vertical, so it reads at full size in the guide's ~60ch column and on a phone.
    W, h_box, gap, pad = 520, 64, 28, 16
    n = len(steps)
    H = pad*2 + n*h_box + (n-1)*gap
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t">',
             f'<title id="t">{html.escape(title)}</title>',
             f'<rect width="{W}" height="{H}" rx="12" fill="{BG}"/>',
             f'<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z" fill="{ARROW}"/></marker></defs>']
    for i, (head, lines) in enumerate(steps):
        x = pad; y = pad + i*(h_box+gap); w = W - pad*2
        on = i in focus
        parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h_box}" rx="10" fill="{PRI_BG if on else BOX}" stroke="{PRI if on else BORDER}" stroke-width="{2 if on else 1}"/>')
        parts.append(f'<circle cx="{x+30}" cy="{y+h_box/2}" r="14" fill="{PRI if on else BG}" stroke="{PRI if on else BORDER}"/>')
        parts.append(f'<text x="{x+30}" y="{y+h_box/2+5}" text-anchor="middle" font-family="{FONT}" font-size="14" font-weight="600" fill="{BG if on else MUTED}">{i+1}</text>')
        parts.append(f'<text x="{x+58}" y="{y+27}" font-family="{FONT}" font-size="16" font-weight="600" fill="{PRI if on else TEXT}">{html.escape(head)}</text>')
        parts.append(f'<text x="{x+58}" y="{y+47}" font-family="{FONT}" font-size="14" fill="{MUTED}">{html.escape(" ".join(lines))}</text>')
        if i < n-1:
            ax = x + 30; ay = y + h_box + 3
            parts.append(f'<line x1="{ax}" y1="{ay}" x2="{ax}" y2="{ay+gap-8}" stroke="{ARROW}" stroke-width="1.5" marker-end="url(#a)"/>')
    parts.append('</svg>')
    open(f"{out}/{name}.svg","w").write("\n".join(parts)+"\n")

out = sys.argv[1]
diagram("how-potluck-works",
  "How Potluck works: someone opens the join page or a signup link, pays with PayPal, appears in People, and automatic emails reach them through the Outbox.",
  [("Join page", ["From a signup link,", "QR code or website"]),
   ("Pay with PayPal", ["Yearly membership,", "renews by itself"]),
   ("People", ["They're added with", "their tier and payment"]),
   ("Automatic emails", ["Welcome, check-ins,", "survey and more"]),
   ("Outbox", ["Review if needed,", "sends ~10:30 am"])],
  {2}, out)
diagram("automatic-email-journey",
  "How an automatic email is sent: something happens, Potluck waits the time you set, the email waits in the Outbox for review if needed, then it sends at about 10:30 am.",
  [("Something happens", ["Someone joins, gets", "a tag, or cancels"]),
   ("Potluck waits", ["Right away, or the", "delay you chose"]),
   ("Outbox", ["Waits for approval", "if you asked it to"]),
   ("Sent", ["Once a day at", "about 10:30 am"])],
  {2}, out)
diagram("how-someone-joins",
  "How someone joins: they open the join page or a signup link, pick a tier, pay with PayPal, then appear in People and get the thank-you page.",
  [("Open the join page", ["Your heading", "and benefits"]),
   ("Pick a tier", ["The options and", "prices you set"]),
   ("Pay with PayPal", ["Yearly, renews", "by itself"]),
   ("They're in People", ["And see your", "What happens next"])],
  {0,1}, out)
