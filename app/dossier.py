"""Local, text-only evidence rendering. Imported markup must remain literal."""

from datetime import UTC, datetime
from html import escape
from io import BytesIO
from pathlib import Path

import reportlab
from reportlab.graphics.shapes import Drawing, Rect
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from .history import DEMO, INDIA

for face, suffix in [("Body", ""), ("Bold", "Bd")]:
    pdfmetrics.registerFont(
        TTFont(
            face, str(Path(reportlab.__file__).parent / "fonts" / f"Vera{suffix}.ttf")
        )
    )
INK = "#142940"
SOFT = "#526475"
TEAL = "#007669"
RED = "#cb4c29"


def stamp(t):
    return t.astimezone(UTC).strftime("%d %b %Y %H:%M:%S UTC")


def money(n):
    if n is None:
        return "Unavailable"
    whole, decimal = f"{abs(float(n)):.2f}".split(".")
    groups = [whole[-3:]]
    prefix = whole[:-3]
    while prefix:
        groups.insert(0, prefix[-2:])
        prefix = prefix[:-2]
    return "INR " + ("-" if float(n) < 0 else "") + ",".join(groups) + "." + decimal


def text(value, size=10, color=INK, bold=False, keep=False):
    literal = escape(str(value).replace("₹", "INR ")).replace("\n", "<br/>")
    return Paragraph(
        literal,
        ParagraphStyle(
            "body",
            fontName="Bold" if bold else "Body",
            fontSize=size,
            leading=size * 1.45,
            textColor=HexColor(color),
            spaceAfter=5,
            keepWithNext=keep,
        ),
    )


def document(title, section):
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=48,
        rightMargin=48,
        topMargin=85,
        bottomMargin=64,
        title="DealTrace " + title,
    )
    created = stamp(datetime.now(UTC))

    def frame(c, doc):
        c.setFillColor(HexColor(INK))
        c.rect(0, 782, A4[0], 60, fill=1, stroke=0)
        c.setFillColor(HexColor("#ff6940"))
        c.rect(48, 802, 5, 21, fill=1, stroke=0)
        c.setFillColorRGB(1, 1, 1)
        c.setFont("Bold", 16)
        c.drawString(62, 806, "DealTrace")
        c.setFont("Body", 9)
        c.drawRightString(547, 808, section)
        c.setFillColor(HexColor(SOFT))
        c.setFont("Body", 8)
        c.drawString(48, 33, "Private   /   Generated " + created)
        c.drawRightString(547, 33, f"{title}    /    {doc.page:02}")

    return buf, doc, frame


def dossier(view, batch, group, model):
    buf, doc, frame = document(
        "Evidence dossier", "DEAL AUTOPSY     /     INVESTIGATION"
    )
    s = view["state"]
    origin = {
        INDIA: "India · Generated",
        DEMO: "Original fictional demo",
        None: "No visible batch",
    }.get(batch, "Imported CRM")
    story = [
        text(origin + "   /   " + view["opportunity_id"], 10, TEAL, True),
        text(s["name"] or "Name unavailable", 22, INK, True),
        text("Knowledge cutoff   " + stamp(view["as_of"]), 11, SOFT),
        Spacer(1, 8),
    ]
    summary = Table(
        [
            [text(v, 9, SOFT, True) for v in ("AMOUNT", "STAGE", "OUTCOME")],
            [
                text(v, 11, INK, True)
                for v in (
                    money(s["amount_inr"]),
                    s["stage"] or "Unavailable",
                    s["outcome"] or "Unavailable",
                )
            ],
        ],
        colWidths=[175, 165, 145],
        splitInRow=1,
    )
    summary.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), HexColor("#eff5f5")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(summary)

    def section(label):
        story.extend([Spacer(1, 11), text(label, 13, INK, True, True)])

    section("Executive summary")
    rows = view["events"]
    story.append(
        text(
            f"{len(rows)} visible records, including {sum(e['kind'] == 'activity' for e in rows)} activity entries. "
            + (
                "Field sources   "
                + ", ".join(
                    f"{k.replace('amount_inr', 'amount')} [{v}]"
                    for k, v in view["supporting_event_ids"].items()
                )
                if rows
                else "No documented state at this cutoff."
            )
        )
    )
    section("Recorded evidence")
    for e in rows:
        changes = " · ".join(
            filter(
                None,
                [
                    e["kind"],
                    e["stage"],
                    money(e["amount_inr"]) if e["amount_inr"] is not None else "",
                ],
            )
        )
        story.extend(
            [
                text(f"[{e['id']}]   {changes}", 10, TEAL, True, True),
                text(
                    f"Occurred {stamp(e['occurred_at'])}    /    Recorded {stamp(e['recorded_at'])}",
                    8,
                    SOFT,
                    False,
                    True,
                ),
                text(e["detail"]),
            ]
        )
    start = len(story)
    section("Comparable opportunities")
    n, w, k = group["size"], group["wins"], group["known"]
    story.append(
        text(
            f"Same batch, within 10% of visible amount. {n} peers. {w} wins among {k} documented outcomes. "
            + (f"Rate {w / k:.1%}." if k >= 2 else "Insufficient evidence for a rate.")
        )
    )
    if n:
        chart = Drawing(480, 14)
        pos = 0
        for value, color in [(w, TEAL), (k - w, RED), (n - k, "#c6d2dc")]:
            width = 480 * value / n
            chart.add(
                Rect(pos, 2, width, 10, strokeColor=None, fillColor=HexColor(color))
            )
            pos += width
        story.extend(
            [
                chart,
                text(
                    f"Teal   {w} wins      Rust   {k - w} other closures      Grey   {n - k} unknown",
                    8,
                    SOFT,
                ),
            ]
        )
        for m in group["members"][:3]:
            story.append(
                text(
                    f"{m['id']}   {money(m['amount_inr'])} [{m['amount_source']}]   {m['outcome'] or 'Unavailable'} "
                    + (f"[{m['outcome_source']}]" if m["outcome_source"] else ""),
                    9,
                )
            )
    story[start:] = [KeepTogether(story[start:])]
    section("Model assessment")
    if "unavailable" in model:
        story.append(text(model["unavailable"]))
    else:
        story.append(
            text(
                f"Simulated day 14 · {stamp(model['at'])} · {model['model']} {model['version']} · {model['probability']:.1%} win estimate. Reference {model['baseline']:.1%}.",
                10,
                TEAL,
            )
        )
        for f in model["factors"]:
            story.append(
                text(
                    f"{f['key']}   {f['value']}    {100 * f['delta']:+.2f} percentage points    [{f['source']}]",
                    9,
                )
            )
    section("Scope and limitations")
    story.append(
        text(
            "Only events both observed and entered by the cutoff are included. Notes and current CRM snapshots are excluded. Missing observations remain unavailable. Associations do not establish cause. Synthetic scores have weak discrimination.",
            9,
            SOFT,
        )
    )
    if batch:
        story.append(text("Batch SHA-256   " + batch, 8, SOFT))
    doc.build(story, onFirstPage=frame, onLaterPages=frame)
    return buf.getvalue()


def grid(rows, widths):
    table = Table(
        [
            [text(cell, 9, INK if i else SOFT, not i) for cell in row]
            for i, row in enumerate(rows)
        ],
        colWidths=widths,
        repeatRows=1,
    )
    table.setStyle(
        TableStyle(
            [
                (
                    "ROWBACKGROUNDS",
                    (0, 0),
                    (-1, -1),
                    [HexColor("#edf3f6"), HexColor("#ffffff")],
                ),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return table


def outlook(ledger, cutoff):
    buf, doc, frame = document("Revenue outlook", "PLANNING     /     FORECAST")
    f = ledger["forecast"]
    values = [["Method", "MAE · INR", "RMSE · INR", "WAPE"]]
    for name, m in ledger["metrics"].items():
        if m:
            values.append(
                [
                    "Equal blend" if name == "expected" else name.title(),
                    money(m["mae"]),
                    money(m["rmse"]),
                    f"{m['wape']:.2%}" if m["wape"] is not None else "—",
                ]
            )
    story = [
        text("India · Fictional data    /    " + f["month"], 11, TEAL, True),
        text(money(f["expected"]), 23, INK, True),
        text("Expected monthly wins   /   Cutoff " + stamp(cutoff), 10, SOFT),
        Spacer(1, 12),
        text("Opening pipeline", 13, INK, True),
        text(
            f"{f['open_count']} unresolved opportunities worth {money(f['pipeline'])}. The trailing six months of wins from opening deals divided by their total opening exposure gives a realization rate of {f['weight']:.2%}."
        ),
        text(
            f"Equal blend of pipeline × realization ({money(f['weighted'])}) and the last three months’ average ({money(f['moving'])})."
        ),
        Spacer(1, 8),
        text("Downside to upside", 13, INK, True),
        text(money(f.get("low")) + "  to  " + money(f.get("high")), 12, TEAL, True),
        text(
            "10th and 90th residual ranks from up to 18 earlier forecasts. Requires six errors. This range carries no coverage guarantee.",
            9,
            SOFT,
        ),
        Spacer(1, 12),
        text(
            f"Rolling replay   /   {ledger['evaluated']} completed months",
            13,
            INK,
            True,
        ),
        grid(values, [120, 130, 130, 110]),
        Spacer(1, 12),
        text(
            "Revenue is counted when a win becomes visible. All methods use only records available before each UTC month. WAPE divides total absolute error by total revenue. Zero months remain in the test.",
            9,
            SOFT,
        ),
        text(
            "Use Download ledger in Forecast for monthly results and event IDs. Generated India batch SHA-256",
            9,
            SOFT,
        ),
        text(INDIA, 8, SOFT),
    ]
    doc.build(story, onFirstPage=frame, onLaterPages=frame)
    return buf.getvalue()


def evaluation(reports):
    from reportlab.platypus import PageBreak

    buf, doc, frame = document("Model evaluation", "MODEL LAB     /     VALIDATION")
    story = []
    for d in reports:
        if story:
            story.append(PageBreak())
        m = d["metrics"]["Selected"]
        interval = d.get("auc_interval")
        cells = [["Candidate", "ROC-AUC", "AP", "Bal. acc.", "F1", "Brier", "Log loss"]]
        for k, r in d["metrics"].items():
            cells.append(
                [
                    k,
                    *[
                        f"{r[field]:.3f}"
                        for field in ("auc", "ap", "balanced", "f1", "brier", "loss")
                    ],
                ]
            )
        story.extend(
            [
                text(f"{d['name']}   /   {d['version']}", 11, TEAL, True),
                text(f"{d['model']}   ·   AUC {m['auc']:.3f}", 20, INK, True),
                text(
                    f"{d['eligible']:,} eligible of {d['rows']:,} source rows. Saved {d['trained']}",
                    9,
                    SOFT,
                ),
                Spacer(1, 10),
                text(d["method"]),
                Spacer(1, 12),
                grid(cells, [113, 72, 49, 71, 51, 60, 70]),
                Spacer(1, 14),
                text("Selected performance", 13, INK, True),
                text(
                    f"Precision {m['precision']:.3f}   /   Recall {m['recall']:.3f}   /   Calibration error {m['ece']:.3f}"
                ),
                text(
                    f"Confusion matrix {m['matrix']}   ·   Actual rows and predicted columns, loss first."
                ),
                text(
                    f"Bootstrap AUC range {interval[0]:.3f} to {interval[1]:.3f}"
                    if interval
                    else "Bootstrap range unavailable."
                ),
                Spacer(1, 14),
                text("Use and limits", 13, INK, True),
                text(
                    {
                        "India": "Fictional simulation. Weak ranking. Excludes unresolved labels. Do not use for customer decisions.",
                        "Salvirt": "Repeated grouped evaluation counts each example three times. No time replay or independent holdout.",
                        "Maven": "Fictional benchmark. The selected prior gives identical scores to every record.",
                    }[d["name"]]
                ),
                text(
                    "Average precision (AP) and balanced accuracy describe different properties. Compare candidates within one dataset only. Full metrics and fold details are in the Model Lab JSON.",
                    9,
                    SOFT,
                ),
                Spacer(1, 12),
                text("Artifact SHA-256   " + d["sha"], 8, SOFT),
            ]
        )
    doc.build(story, onFirstPage=frame, onLaterPages=frame)
    return buf.getvalue()
