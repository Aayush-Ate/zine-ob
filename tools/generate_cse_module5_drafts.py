#!/usr/bin/env python3
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
import math
import zipfile


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "cad_drafts" / "cse_module5_aayush"


ACI = {
    "white": 7,
    "black": 250,
    "green": 3,
    "dark_green": 94,
    "blue": 5,
    "dark_blue": 178,
    "yellow": 2,
    "orange": 30,
    "red": 1,
    "cyan": 4,
    "magenta": 6,
    "gray": 8,
    "light_gray": 254,
    "dark_gray": 9,
}

SVG = {
    "white": "#ffffff",
    "black": "#111111",
    "green": "#16914a",
    "dark_green": "#0f5f31",
    "blue": "#1864d8",
    "dark_blue": "#0b3e91",
    "yellow": "#f0c419",
    "orange": "#f58220",
    "red": "#d6422b",
    "cyan": "#40c7d9",
    "magenta": "#bc64d8",
    "gray": "#8a8a8a",
    "light_gray": "#eef4f4",
    "dark_gray": "#3f3f3f",
}


@dataclass
class DxfSvgWriter:
    name: str
    width: float = 420.0
    height: float = 297.0
    dxf: list[str] = field(default_factory=list)
    svg: list[str] = field(default_factory=list)

    def begin(self) -> None:
        self.dxf = [
            "0", "SECTION", "2", "HEADER",
            "9", "$ACADVER", "1", "AC1009",
            "9", "$INSUNITS", "70", "4",
            "0", "ENDSEC",
            "0", "SECTION", "2", "TABLES",
            "0", "TABLE", "2", "LAYER", "70", "12",
        ]
        for layer, color in [
            ("FRAME", "black"),
            ("BOARD", "green"),
            ("COMPONENT", "dark_gray"),
            ("CONNECTOR", "yellow"),
            ("PINS", "orange"),
            ("TEXT", "black"),
            ("LABEL", "dark_green"),
            ("DIM", "cyan"),
            ("SIGNAL", "blue"),
            ("POWER", "red"),
            ("FILL", "gray"),
            ("HOLE", "white"),
        ]:
            self.dxf += [
                "0", "LAYER", "2", layer, "70", "0",
                "62", str(ACI[color]), "6", "CONTINUOUS",
            ]
        self.dxf += ["0", "ENDTAB", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES"]
        self.svg = [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.width}mm" height="{self.height}mm" viewBox="0 0 {self.width} {self.height}">',
            '<rect width="100%" height="100%" fill="#fff"/>',
            '<style>text{font-family:Arial,Helvetica,sans-serif}.mono{font-family:monospace}</style>',
        ]

    def finish(self) -> None:
        self.dxf += ["0", "ENDSEC", "0", "EOF"]
        self.svg += ["</svg>"]

    def save(self, out_dir: Path) -> None:
        (out_dir / f"{self.name}.dxf").write_text("\n".join(self.dxf) + "\n", encoding="ascii")
        (out_dir / f"{self.name}.svg").write_text("\n".join(self.svg) + "\n", encoding="ascii")

    def _svg_y(self, y: float) -> float:
        return self.height - y

    def line(self, x1, y1, x2, y2, layer="FRAME", color="black", width=0.35) -> None:
        self.dxf += [
            "0", "LINE", "8", layer, "62", str(ACI[color]),
            "10", f"{x1:.3f}", "20", f"{y1:.3f}", "30", "0.0",
            "11", f"{x2:.3f}", "21", f"{y2:.3f}", "31", "0.0",
        ]
        self.svg.append(
            f'<line x1="{x1:.3f}" y1="{self._svg_y(y1):.3f}" x2="{x2:.3f}" y2="{self._svg_y(y2):.3f}" '
            f'stroke="{SVG[color]}" stroke-width="{width}" stroke-linecap="round"/>'
        )

    def rect(self, x, y, w, h, layer="COMPONENT", stroke="black", fill=None, width=0.35) -> None:
        if fill:
            self.solid(x, y, x + w, y, x + w, y + h, x, y + h, layer=layer, color=fill)
        self.line(x, y, x + w, y, layer, stroke, width)
        self.line(x + w, y, x + w, y + h, layer, stroke, width)
        self.line(x + w, y + h, x, y + h, layer, stroke, width)
        self.line(x, y + h, x, y, layer, stroke, width)

    def solid(self, x1, y1, x2, y2, x3, y3, x4, y4, layer="FILL", color="gray") -> None:
        self.dxf += [
            "0", "SOLID", "8", layer, "62", str(ACI[color]),
            "10", f"{x1:.3f}", "20", f"{y1:.3f}", "30", "0.0",
            "11", f"{x2:.3f}", "21", f"{y2:.3f}", "31", "0.0",
            "12", f"{x3:.3f}", "22", f"{y3:.3f}", "32", "0.0",
            "13", f"{x4:.3f}", "23", f"{y4:.3f}", "33", "0.0",
        ]
        points = " ".join(
            f"{x:.3f},{self._svg_y(y):.3f}"
            for x, y in [(x1, y1), (x2, y2), (x3, y3), (x4, y4)]
        )
        self.svg.append(f'<polygon points="{points}" fill="{SVG[color]}"/>')

    def circle(self, x, y, r, layer="COMPONENT", stroke="black", fill=None, width=0.35) -> None:
        if fill:
            self.solid_circle(x, y, r, layer, fill)
        self.dxf += [
            "0", "CIRCLE", "8", layer, "62", str(ACI[stroke]),
            "10", f"{x:.3f}", "20", f"{y:.3f}", "30", "0.0", "40", f"{r:.3f}",
        ]
        fill_attr = "none"
        self.svg.append(
            f'<circle cx="{x:.3f}" cy="{self._svg_y(y):.3f}" r="{r:.3f}" fill="{fill_attr}" '
            f'stroke="{SVG[stroke]}" stroke-width="{width}"/>'
        )

    def solid_circle(self, x, y, r, layer="FILL", color="gray", segments=24) -> None:
        pts = [
            (x + math.cos(2 * math.pi * i / segments) * r, y + math.sin(2 * math.pi * i / segments) * r)
            for i in range(segments)
        ]
        for i in range(1, segments - 1):
            x1, y1 = pts[0]
            x2, y2 = pts[i]
            x3, y3 = pts[i + 1]
            self.solid(x1, y1, x2, y2, x3, y3, x3, y3, layer, color)
        self.svg.append(f'<circle cx="{x:.3f}" cy="{self._svg_y(y):.3f}" r="{r:.3f}" fill="{SVG[color]}"/>')

    def text(self, x, y, value, size=3.0, layer="TEXT", color="black", cls="", anchor="start") -> None:
        safe = value.replace("\n", " ")
        self.dxf += [
            "0", "TEXT", "8", layer, "62", str(ACI[color]),
            "10", f"{x:.3f}", "20", f"{y:.3f}", "30", "0.0",
            "40", f"{size:.3f}", "1", safe,
        ]
        svg_anchor = {"start": "start", "middle": "middle", "end": "end"}[anchor]
        self.svg.append(
            f'<text x="{x:.3f}" y="{self._svg_y(y):.3f}" font-size="{size:.3f}" '
            f'fill="{SVG[color]}" text-anchor="{svg_anchor}" class="{cls}">{escape_xml(safe)}</text>'
        )


def escape_xml(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def frame(w: DxfSvgWriter, topic: str) -> None:
    w.rect(8, 8, 404, 281, layer="FRAME", stroke="black", fill=None, width=0.5)
    w.rect(13, 13, 394, 271, layer="FRAME", stroke="gray", fill=None, width=0.25)
    w.text(18, 274, "NAME  AAYUSH ATE", 3.0, "TEXT", "black", "mono")
    w.text(18, 268, "USN   1BF25CS010", 3.0, "TEXT", "black", "mono")
    w.text(18, 262, "STREAM COMPUTER SCIENCE AND ENGINEERING", 3.0, "TEXT", "black", "mono")
    w.text(18, 256, f"TOPIC {topic.upper()}", 2.8, "TEXT", "black", "mono")
    w.text(210, 24, topic, 6.0, "LABEL", "dark_green", "mono", "middle")
    w.text(210, 16, "BMSCE - Applied Engineering Graphics - CSE Stream Module 5", 3.6, "TEXT", "dark_green", "mono", "middle")


def board(w: DxfSvgWriter, x: float, y: float, bw: float, bh: float, label: str, color="green") -> None:
    w.rect(x, y, bw, bh, layer="BOARD", stroke="black", fill=color, width=0.8)
    w.rect(x + 3, y + 3, bw - 6, bh - 6, layer="BOARD", stroke="white", fill=None, width=0.25)
    for hx, hy in [(x + 8, y + 8), (x + bw - 8, y + 8), (x + 8, y + bh - 8), (x + bw - 8, y + bh - 8)]:
        w.circle(hx, hy, 3.0, layer="HOLE", stroke="white", fill=None, width=0.45)
    w.text(x + bw / 2, y + bh - 18, label, 5.0, "LABEL", "white", "mono", "middle")


def pins(w: DxfSvgWriter, x: float, y: float, count: int, label: str, horizontal=True) -> None:
    pitch = 6.2
    for i in range(count):
        px = x + (i * pitch if horizontal else 0)
        py = y + (0 if horizontal else i * pitch)
        w.rect(px, py, 4.4, 4.4, layer="PINS", stroke="black", fill="yellow", width=0.25)
        w.circle(px + 2.2, py + 2.2, 0.9, layer="PINS", stroke="black", fill="black", width=0.15)
    w.text(x, y - 4.6 if horizontal else y + count * pitch + 2, label, 2.8, "TEXT", "black", "mono")


def chip(w: DxfSvgWriter, x, y, wid, hei, label, sub="") -> None:
    w.rect(x, y, wid, hei, layer="COMPONENT", stroke="black", fill="dark_gray", width=0.45)
    w.circle(x + 5, y + hei - 6, 1.2, layer="COMPONENT", stroke="black", fill="black", width=0.2)
    w.text(x + wid / 2, y + hei / 2 + 2.5, label, 3.6, "TEXT", "white", "mono", "middle")
    if sub:
        w.text(x + wid / 2, y + hei / 2 - 4.5, sub, 2.6, "TEXT", "white", "mono", "middle")


def add_note_box(w: DxfSvgWriter, rows: list[str]) -> None:
    w.rect(20, 56, 62, 46, layer="FRAME", stroke="black", fill=None, width=0.35)
    yy = 94
    for row in rows:
        w.text(23, yy, row, 2.6, "TEXT", "black", "mono")
        yy -= 6


def text_color(fill: str) -> str:
    return "black" if fill in {"white", "yellow", "gray", "light_gray", "cyan"} else "white"


def legend(w: DxfSvgWriter) -> None:
    w.rect(16, 36, 388, 31, layer="FRAME", stroke="light_gray", fill="light_gray", width=0.2)
    items = [
        ("Ground", "black"),
        ("Power", "red"),
        ("LED", "green"),
        ("Digital/GPIO", "orange"),
        ("Analog", "yellow"),
        ("Bus/Interface", "cyan"),
        ("Internal Part", "gray"),
        ("Connector", "dark_gray"),
        ("Default", "yellow"),
    ]
    x = 28
    y = 57
    for index, (label, color) in enumerate(items):
        if index == 5:
            x = 28
            y = 44
        w.rect(x, y - 3, 5, 5, layer="FILL", stroke=color, fill=color, width=0.2)
        w.text(x + 9, y - 1, label, 3.0, "TEXT", "black", "mono")
        x += 70 if index < 5 else 78


def label_bar(w: DxfSvgWriter, x: float, y: float, segments: list[tuple[str, str, float]], anchor: str) -> tuple[float, float]:
    total = sum(seg[2] for seg in segments)
    start_x = x - total if anchor == "end" else x
    cx = start_x
    for text, color, width in segments:
        w.rect(cx, y - 3.2, width, 6.4, layer="PINS", stroke="white", fill=color, width=0.22)
        w.text(cx + width / 2, y - 1.0, text, 2.45, "TEXT", text_color(color), "mono", "middle")
        cx += width
    return start_x, start_x + total


def callout(
    w: DxfSvgWriter,
    board_x: float,
    board_w: float,
    y: float,
    side: str,
    segments: list[tuple[str, str, float]],
) -> None:
    if side == "left":
        pin_x = board_x
        start, end = label_bar(w, 174, y, segments, "end")
        w.line(end, y, pin_x - 4, y, "SIGNAL", "gray", 0.28)
    else:
        pin_x = board_x + board_w
        start, end = label_bar(w, 246, y, segments, "start")
        w.line(pin_x + 4, y, start, y, "SIGNAL", "gray", 0.28)
    w.circle(pin_x, y, 2.7, layer="PINS", stroke="white", fill="gray", width=0.22)
    w.circle(pin_x, y, 0.9, layer="PINS", stroke="white", fill="white", width=0.15)


def draw_pinout_body(
    w: DxfSvgWriter,
    title: str,
    board_name: str,
    chip_name: str,
    chip_subtitle: str,
    board_color: str,
    left: list[list[tuple[str, str, float]]],
    right: list[list[tuple[str, str, float]]],
    notes: list[str],
    details: str,
) -> None:
    frame(w, title)
    legend(w)
    board_x, board_y, board_w, board_h = 184.0, 78.0, 52.0, 144.0
    w.rect(board_x, board_y, board_w, board_h, layer="BOARD", stroke="white", fill=board_color, width=0.45)
    for hx, hy in [(board_x + 6, board_y + 7), (board_x + board_w - 6, board_y + 7), (board_x + 6, board_y + board_h - 7), (board_x + board_w - 6, board_y + board_h - 7)]:
        w.circle(hx, hy, 2.8, "HOLE", "white", fill="white", width=0.2)
    left_pin_rows = [board_y + board_h - 12 - i * min(8.0, 128 / max(len(left), len(right), 1)) for i in range(len(left))]
    right_pin_rows = [board_y + board_h - 12 - i * min(8.0, 128 / max(len(left), len(right), 1)) for i in range(len(right))]
    for i, py in enumerate(left_pin_rows):
        target_y = board_y + 112 - i * 3.2 if i < 6 else board_y + 132 - i * 5.1
        trace(w, [(board_x + 1.8, py), (board_x + 10 + (i % 4) * 2, py), (board_x + 16, target_y)], "cyan" if i > 5 else "red", 0.24, i % 4 == 0)
    for i, py in enumerate(right_pin_rows):
        target_y = board_y + 108 - i * 3.0 if i < 8 else board_y + 72 + (i - 8) * 4.0
        trace(w, [(board_x + board_w - 1.8, py), (board_x + board_w - 10 - (i % 4) * 2, py), (board_x + 36, target_y)], "cyan" if i not in {8, 9} else "red", 0.24, i % 5 == 0)
    trace(w, [(board_x + 26, board_y + 38), (board_x + 26, board_y + 52), (board_x + 26, board_y + 62)], "cyan", 0.34, True)
    trace(w, [(board_x + 14, board_y + 22), (board_x + 14, board_y + 50), (board_x + 19, board_y + 62)], "red", 0.42, True)
    passive_row(w, board_x + 6, board_y + 92, 7, vertical=True)
    passive_row(w, board_x + 39, board_y + 92, 7, vertical=True)
    w.rect(board_x + 13, board_y + board_h - 30, 26, 24, layer="COMPONENT", stroke="gray", fill="gray", width=0.3)
    for i in range(5):
        w.line(board_x + 14, board_y + board_h - 12 - i * 4, board_x + 38, board_y + board_h - 12 - i * 4, "COMPONENT", "dark_gray", 0.35)
    chip(w, board_x + 12, board_y + 56, 28, 28, chip_name, chip_subtitle)
    w.text(board_x + board_w / 2, board_y + 42, board_name, 3.1, "TEXT", "white", "mono", "middle")
    w.text(board_x + board_w / 2, board_y + 31, details, 2.35, "TEXT", "white", "mono", "middle")
    for x in [board_x + 14, board_x + 26, board_x + 38]:
        w.line(x, board_y + 38, x, board_y + 13, "SIGNAL", "cyan", 0.35)
        w.circle(x, board_y + 13, 2.2, "SIGNAL", "yellow", fill="yellow", width=0.2)
    row_gap = min(8.0, 128 / max(len(left), len(right), 1))
    start_y = board_y + board_h - 12
    for index, segments in enumerate(left):
        callout(w, board_x, board_w, start_y - index * row_gap, "left", segments)
    for index, segments in enumerate(right):
        callout(w, board_x, board_w, start_y - index * row_gap, "right", segments)
    add_note_box(w, notes)


def seg(text: str, color: str, width: float) -> tuple[str, str, float]:
    return (text, color, width)


def badge(w: DxfSvgWriter, x: float, y: float, text: str, color: str, width: float = 28.0, anchor: str = "start") -> tuple[float, float]:
    start_x = x - width if anchor == "end" else x
    w.rect(start_x, y - 3.2, width, 6.4, layer="PINS", stroke="white", fill=color, width=0.22)
    w.text(start_x + width / 2, y - 1.0, text, 2.45, "TEXT", text_color(color), "mono", "middle")
    return start_x, start_x + width


def leader_badge(
    w: DxfSvgWriter,
    from_x: float,
    from_y: float,
    label_x: float,
    label_y: float,
    text: str,
    color: str,
    width: float = 34.0,
    anchor: str = "start",
) -> None:
    start, end = badge(w, label_x, label_y, text, color, width, anchor)
    line_x = end if anchor == "end" else start
    w.line(from_x, from_y, line_x, label_y, "SIGNAL", "gray", 0.25)
    w.circle(from_x, from_y, 1.4, "PINS", "white", fill="gray", width=0.18)


def port_block(w: DxfSvgWriter, x: float, y: float, label: str, color: str = "gray", wide: float = 28.0, high: float = 18.0) -> None:
    w.rect(x, y, wide, high, layer="CONNECTOR", stroke="black", fill=color, width=0.4)
    w.rect(x + 4, y + 4, wide - 8, high - 8, layer="CONNECTOR", stroke="dark_gray", fill=None, width=0.25)
    w.text(x + wide / 2, y + high / 2 - 1, label, 2.7, "TEXT", text_color(color), "mono", "middle")


def via(w: DxfSvgWriter, x: float, y: float, color: str = "yellow", r: float = 1.35) -> None:
    w.circle(x, y, r, "SIGNAL", color, fill=color, width=0.16)
    w.circle(x, y, r * 0.45, "SIGNAL", "dark_green", fill="dark_green", width=0.1)


def trace(w: DxfSvgWriter, points: list[tuple[float, float]], color: str = "cyan", width: float = 0.42, vias: bool = True) -> None:
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        w.line(x1, y1, x2, y2, "SIGNAL", color, width)
    if vias:
        for x, y in points[1:-1]:
            via(w, x, y, "yellow", 1.05)


def fanout_traces(
    w: DxfSvgWriter,
    starts: list[tuple[float, float]],
    target_x: float,
    target_y: float,
    color: str = "cyan",
    step: float = 2.4,
) -> None:
    for i, (sx, sy) in enumerate(starts):
        mid_y = target_y + (i - len(starts) / 2) * step
        trace(w, [(sx, sy), (sx, mid_y), (target_x, mid_y), (target_x, target_y)], color, 0.28, i % 3 == 0)


def passive_row(w: DxfSvgWriter, x: float, y: float, count: int, vertical: bool = False) -> None:
    for i in range(count):
        px = x if vertical else x + i * 7
        py = y + i * 7 if vertical else y
        w.rect(px, py, 4, 2.4, "COMPONENT", "dark_gray", "gray", 0.18)


def arduino(w: DxfSvgWriter) -> None:
    frame(w, "Arduino UNO R3 - Board Layout and Pin Map")
    legend(w)
    bx, by, bw, bh = 82, 76, 256, 138
    board(w, bx, by, bw, bh, "Arduino UNO R3", "green")
    w.solid(bx + bw - 22, by + bh - 28, bx + bw, by + bh - 28, bx + bw, by + bh - 12, bx + bw - 14, by + bh - 18, "BOARD", "white")
    w.solid(bx + bw - 20, by + 10, bx + bw, by + 10, bx + bw, by + 27, bx + bw - 14, by + 22, "BOARD", "white")
    for offset in range(0, 8):
        trace(w, [(bx + 72 + offset * 6.2, by + 124), (bx + 112 + offset * 3, by + 111), (bx + 128 + offset * 2, by + 82)], "cyan", 0.28, offset % 2 == 0)
    for offset in range(8, 14):
        trace(w, [(bx + 72 + offset * 6.2, by + 124), (bx + 172 + (offset - 8) * 3, by + 112), (bx + 188 + (offset - 8) * 2, by + 82)], "cyan", 0.28, offset % 2 == 0)
    for offset in range(6):
        trace(w, [(bx + 106 + offset * 6.2, by + 12), (bx + 146 + offset * 4, by + 33), (bx + 152 + offset * 3, by + 45)], "yellow", 0.3, True)
    trace(w, [(bx + 38, by + 63), (bx + 60, by + 63), (bx + 72, by + 50), (bx + 104, by + 50)], "cyan", 0.36, True)
    trace(w, [(bx + 38, by + 106), (bx + 70, by + 106), (bx + 98, by + 96), (bx + 116, by + 96)], "red", 0.48, True)
    trace(w, [(bx + 216, by + 36), (bx + 206, by + 54), (bx + 196, by + 64)], "orange", 0.32, True)
    passive_row(w, bx + 70, by + 86, 8)
    passive_row(w, bx + 206, by + 74, 6, vertical=True)
    port_block(w, bx + 4, by + 48, "USB-B", "gray", 34, 30)
    port_block(w, bx + 4, by + 92, "DC JACK", "dark_gray", 34, 28)
    chip(w, bx + 104, by + 44, 92, 36, "ATMEGA328P", "8-bit AVR")
    chip(w, bx + 58, by + 38, 36, 24, "16U2", "USB-UART")
    w.rect(bx + 102, by + 83, 42, 17, "COMPONENT", "orange", "yellow", 0.35)
    w.text(bx + 123, by + 89, "16 MHz", 3.0, "TEXT", "white", "mono", "middle")
    w.rect(bx + 205, by + 27, 22, 18, "COMPONENT", "black", "blue", 0.35)
    w.text(bx + 216, by + 33, "RESET", 2.5, "TEXT", "white", "mono", "middle")
    pins(w, bx + 198, by + 84, 3, "ICSP", horizontal=False)
    trace(w, [(bx + 200, by + 88), (bx + 190, by + 82)], "cyan", 0.28, False)
    trace(w, [(bx + 200, by + 94), (bx + 184, by + 82)], "cyan", 0.28, False)
    trace(w, [(bx + 200, by + 100), (bx + 178, by + 82)], "cyan", 0.28, False)
    pins(w, bx + 66, by + 124, 14, "DIGITAL HEADER D0-D13")
    pins(w, bx + 66, by + 6, 8, "POWER + ANALOG HEADER")
    for i, label in enumerate(["D0/RX", "D1/TX", "D2/INT0", "D3/PWM", "D4", "D5/PWM", "D6/PWM", "D7"]):
        leader_badge(w, bx + 70 + i * 6.2, by + 126.5, 70, 206 - i * 7, label, "orange", 34, "end")
    for i, label in enumerate(["D8", "D9/PWM", "D10/SS", "D11/MOSI", "D12/MISO", "D13/SCK"]):
        leader_badge(w, bx + 120 + i * 6.2, by + 126.5, 350, 206 - i * 8, label, "orange", 36, "start")
    for i, label in enumerate(["A0", "A1", "A2", "A3", "A4/SDA", "A5/SCL"]):
        leader_badge(w, bx + 106 + i * 6.2, by + 8.5, 350, 91 + i * 8, label, "yellow", 34, "start")
    for i, label in enumerate(["3V3", "5V", "GND", "VIN"]):
        leader_badge(w, bx + 66 + i * 6.2, by + 8.5, 70, 92 + i * 8, label, "red" if label != "GND" else "black", 28, "end")
    for i, col in enumerate(["green", "yellow", "yellow", "red"]):
        w.circle(bx + 218 + i * 9, by + 112, 3.2, "SIGNAL", col, fill=col, width=0.2)
    w.text(bx + 214, by + 106, "L RX TX PWR", 2.4, "TEXT", "white", "mono")
    add_note_box(w, ["REFERENCE: UNO REV3", "14 DIGITAL I/O, 6 PWM", "6 ANALOG INPUTS", "USB, JACK, ICSP, RESET", "SEPARATE CSE DRAFT 01"])


def raspberry(w: DxfSvgWriter) -> None:
    frame(w, "Raspberry Pi 4 Model B - GPIO and Port Layout")
    legend(w)
    bx, by, bw, bh = 92, 78, 240, 136
    board(w, bx, by, bw, bh, "Raspberry Pi 4 Model B", "green")
    gpio_starts = [(bx + 42 + i * 6.2, by + 114) for i in range(20)]
    fanout_traces(w, gpio_starts[:10], bx + 116, by + 94, "cyan", 1.9)
    fanout_traces(w, gpio_starts[10:], bx + 142, by + 94, "cyan", 1.9)
    trace(w, [(bx + 32, by + 96), (bx + 58, by + 96), (bx + 86, by + 88), (bx + 106, by + 84)], "red", 0.48, True)
    trace(w, [(bx + 34, by + 70), (bx + 72, by + 70), (bx + 104, by + 72)], "cyan", 0.34, True)
    trace(w, [(bx + 34, by + 50), (bx + 74, by + 54), (bx + 104, by + 67)], "cyan", 0.34, True)
    trace(w, [(bx + 214, by + 90), (bx + 188, by + 88), (bx + 162, by + 83)], "cyan", 0.36, True)
    trace(w, [(bx + 214, by + 54), (bx + 180, by + 62), (bx + 160, by + 70)], "blue", 0.34, True)
    trace(w, [(bx + 214, by + 26), (bx + 178, by + 46), (bx + 154, by + 62)], "blue", 0.34, True)
    for offset in range(7):
        trace(w, [(bx + 55 + offset * 5, by + 24), (bx + 88 + offset * 4, by + 42), (bx + 118 + offset * 2, by + 56)], "yellow", 0.25, offset % 2 == 0)
    for x in [bx + 82, bx + 90, bx + 186, bx + 194]:
        via(w, x, by + 106, "yellow", 1.1)
    passive_row(w, bx + 56, by + 88, 7)
    passive_row(w, bx + 188, by + 108, 5, vertical=True)
    pins(w, bx + 40, by + 112, 20, "40-PIN GPIO J8")
    chip(w, bx + 94, by + 54, 52, 36, "BCM2711", "Quad Core")
    w.rect(bx + 150, by + 58, 38, 30, "COMPONENT", "black", "dark_gray", 0.35)
    w.text(bx + 169, by + 71, "LPDDR4", 2.9, "TEXT", "white", "mono", "middle")
    port_block(w, bx + 4, by + 88, "USB-C", "gray", 28, 16)
    port_block(w, bx + 4, by + 63, "HDMI0", "gray", 30, 14)
    port_block(w, bx + 4, by + 43, "HDMI1", "gray", 30, 14)
    port_block(w, bx + 196, by + 76, "RJ45", "gray", 36, 28)
    port_block(w, bx + 198, by + 42, "USB3", "blue", 30, 24)
    port_block(w, bx + 198, by + 16, "USB2", "gray", 30, 20)
    w.rect(bx + 50, by + 12, 42, 12, "CONNECTOR", "black", "yellow", 0.3)
    w.text(bx + 71, by + 15, "CSI / DSI", 2.5, "TEXT", "black", "mono", "middle")
    w.rect(bx + 144, by + 10, 46, 16, "COMPONENT", "black", "dark_gray", 0.3)
    w.text(bx + 167, by + 16, "microSD", 2.8, "TEXT", "white", "mono", "middle")
    gpio_labels = [
        ("1 3V3", "red"), ("2 5V", "red"), ("3 SDA1", "cyan"), ("4 5V", "red"),
        ("5 SCL1", "cyan"), ("6 GND", "black"), ("7 GPIO4", "orange"), ("8 TXD", "cyan"),
        ("9 GND", "black"), ("10 RXD", "cyan"), ("11 GPIO17", "orange"), ("12 GPIO18", "orange"),
        ("19 MOSI", "cyan"), ("21 MISO", "cyan"), ("23 SCLK", "cyan"), ("24 CE0", "cyan"),
        ("27 ID_SD", "cyan"), ("28 ID_SC", "cyan"), ("39 GND", "black"), ("40 GPIO21", "orange"),
    ]
    for i, (label, color) in enumerate(gpio_labels[:10]):
        leader_badge(w, bx + 43 + i * 6.2, by + 114.5, 72, 204 - i * 7, label, color, 34, "end")
    for i, (label, color) in enumerate(gpio_labels[10:]):
        leader_badge(w, bx + 105 + i * 6.2, by + 114.5, 350, 204 - i * 7, label, color, 40, "start")
    add_note_box(w, ["REFERENCE: PI 4 DATASHEET", "40-PIN GPIO HEADER", "2x MICRO-HDMI, USB-C", "USB2/USB3, RJ45, uSD", "SEPARATE CSE DRAFT 02"])


def router(w: DxfSvgWriter) -> None:
    frame(w, "WiFi Router PCB - Component Layout")
    legend(w)
    bx, by, bw, bh = 66, 78, 288, 136
    board(w, bx, by, bw, bh, "Wireless Router PCB", "dark_green")
    for x in [bx + 38, bx + bw - 38]:
        w.line(x, by + bh, x - 34 if x < bx + bw / 2 else x + 34, by + bh + 34, "SIGNAL", "black", 0.65)
        w.circle(x - 34 if x < bx + bw / 2 else x + 34, by + bh + 34, 2.4, "SIGNAL", "black", fill="black", width=0.18)
    trace(w, [(bx + 148, by + 104), (bx + 178, by + 124), (bx + 38, by + bh)], "cyan", 0.55, True)
    trace(w, [(bx + 180, by + 104), (bx + 224, by + 124), (bx + bw - 38, by + bh)], "cyan", 0.55, True)
    trace(w, [(bx + 208, by + 86), (bx + 236, by + 98), (bx + 250, by + 98)], "cyan", 0.4, True)
    for lane in range(4):
        trace(w, [(bx + 234, by + 48 - lane * 2), (bx + 198, by + 58 - lane * 2), (bx + 176, by + 68 - lane)], "orange", 0.24, lane == 0)
    for port in range(4):
        px = bx + 106 + port * 34
        trace(w, [(px, by + 28), (px + 10, by + 48), (bx + 150 + port * 5, by + 64)], "cyan", 0.24, port % 2 == 0)
        trace(w, [(px + 10, by + 28), (px + 18, by + 45), (bx + 156 + port * 5, by + 64)], "cyan", 0.24, port % 2 == 1)
    trace(w, [(bx + 50, by + 56), (bx + 88, by + 64), (bx + 118, by + 72)], "red", 0.5, True)
    trace(w, [(bx + 109, by + 52), (bx + 126, by + 62)], "cyan", 0.3, False)
    trace(w, [(bx + 150, by + 50), (bx + 154, by + 62)], "blue", 0.3, False)
    for i in range(14):
        via(w, bx + 72 + (i % 7) * 18, by + 122 - (i // 7) * 10, "yellow", 1.05)
    passive_row(w, bx + 232, by + 108, 8)
    passive_row(w, bx + 70, by + 62, 6, vertical=True)
    chip(w, bx + 118, by + 62, 62, 42, "ROUTER SoC", "CPU + WLAN")
    w.rect(bx + 190, by + 72, 36, 30, "COMPONENT", "black", "gray", 0.35)
    w.text(bx + 208, by + 85, "RF FEM", 3.0, "TEXT", "black", "mono", "middle")
    chip(w, bx + 92, by + 32, 34, 20, "FLASH", "SPI NOR")
    chip(w, bx + 134, by + 28, 36, 22, "RAM", "DDR")
    w.rect(bx + 28, by + 28, 44, 28, "POWER", "black", "red", 0.35)
    w.text(bx + 50, by + 40, "PMIC / REG", 2.8, "TEXT", "white", "mono", "middle")
    port_block(w, bx + 220, by + 18, "WAN", "orange", 28, 30)
    for i in range(4):
        port_block(w, bx + 92 + i * 34, by + 4, f"LAN{i+1}", "gray", 28, 24)
    w.rect(bx + 236, by + 82, 30, 22, "CONNECTOR", "black", "cyan", 0.3)
    w.text(bx + 251, by + 91, "UART", 2.8, "TEXT", "black", "mono", "middle")
    for i, label in enumerate(["PWR", "SYS", "WLAN", "WAN", "LAN"]):
        w.circle(bx + 30 + i * 12, by + 112, 2.8, "SIGNAL", "green", fill="green", width=0.18)
        w.text(bx + 24 + i * 12, by + 106, label, 1.9, "TEXT", "white", "mono")
    leader_badge(w, bx + 148, by + 84, 58, 204, "SoC: routing + WiFi", "gray", 55, "end")
    leader_badge(w, bx + 208, by + 88, 360, 203, "RF front-end", "cyan", 46, "start")
    leader_badge(w, bx + 50, by + 42, 58, 120, "DC regulator", "red", 44, "end")
    leader_badge(w, bx + 234, by + 34, 360, 121, "WAN port", "orange", 36, "start")
    leader_badge(w, bx + 160, by + 16, 360, 94, "LAN switch ports", "dark_gray", 54, "start")
    leader_badge(w, bx + 38, by + bh, 58, 232, "Left antenna", "cyan", 46, "end")
    leader_badge(w, bx + bw - 38, by + bh, 360, 232, "Right antenna", "cyan", 48, "start")
    add_note_box(w, ["REFERENCE: ROUTER PCB", "SOC, RF, FLASH, RAM", "WAN + 4 LAN RJ45 PORTS", "ANTENNA PATHS SEPARATE", "SEPARATE CSE DRAFT 03"])


def switch(w: DxfSvgWriter) -> None:
    frame(w, "8-Port Ethernet Switch - PCB Layout")
    legend(w)
    bx, by, bw, bh = 54, 78, 312, 132
    board(w, bx, by, bw, bh, "8-Port Gigabit Network Switch", "green")
    for i in range(8):
        px = bx + 18 + i * 37
        target_x = bx + 140 + i * 8
        for pair in range(4):
            y0 = by + 45 + pair * 2.2
            trace(w, [(px + 6 + pair * 5, y0), (px + 10 + pair * 4, by + 62 + pair), (target_x, by + 72 + pair * 2)], "cyan", 0.18, pair == 0 and i % 2 == 0)
    trace(w, [(bx + 43, by + 70), (bx + 80, by + 86), (bx + 132, by + 88)], "red", 0.5, True)
    trace(w, [(bx + 108, by + 62), (bx + 132, by + 80)], "cyan", 0.3, True)
    trace(w, [(bx + 126, by + 62), (bx + 144, by + 80)], "cyan", 0.3, False)
    trace(w, [(bx + 227, by + 65), (bx + 204, by + 78)], "yellow", 0.34, True)
    for i in range(8):
        px = bx + 26 + i * 37
        trace(w, [(px, by + 54), (px, by + 112), (bx + 106 + i * 16, by + 112)], "green", 0.22, i % 2 == 0)
    for row in range(2):
        for col in range(10):
            via(w, bx + 80 + col * 18, by + 122 + row * 8, "yellow", 0.95)
    passive_row(w, bx + 248, by + 82, 8, vertical=True)
    passive_row(w, bx + 74, by + 88, 7)
    chip(w, bx + 132, by + 68, 72, 40, "SWITCH ASIC", "8x PHY MAC")
    chip(w, bx + 92, by + 42, 34, 20, "EEPROM", "I2C")
    w.rect(bx + 210, by + 45, 34, 20, "COMPONENT", "black", "yellow", 0.3)
    w.text(bx + 227, by + 52, "25MHz", 2.8, "TEXT", "white", "mono", "middle")
    w.rect(bx + 22, by + 44, 42, 26, "POWER", "black", "red", 0.35)
    w.text(bx + 43, by + 55, "DC + REG", 2.8, "TEXT", "white", "mono", "middle")
    for i in range(8):
        x = bx + 18 + i * 37
        port_block(w, x, by + 4, f"RJ45-{i+1}", "gray", 31, 26)
        w.rect(x + 3, by + 34, 25, 11, "COMPONENT", "black", "dark_gray", 0.25)
        w.text(x + 15.5, by + 37.5, "MAG", 2.2, "TEXT", "white", "mono", "middle")
        w.line(x + 15.5, by + 45, bx + 168, by + 68, "SIGNAL", "cyan", 0.22)
        w.circle(x + 8, by + 52, 2.2, "SIGNAL", "green", fill="green", width=0.18)
        w.circle(x + 21, by + 52, 2.2, "SIGNAL", "yellow", fill="yellow", width=0.18)
    leader_badge(w, bx + 168, by + 88, 58, 203, "8-port switch ASIC", "gray", 62, "end")
    leader_badge(w, bx + 108, by + 52, 58, 150, "EEPROM", "gray", 34, "end")
    leader_badge(w, bx + 227, by + 55, 360, 151, "25 MHz clock", "yellow", 44, "start")
    leader_badge(w, bx + 43, by + 56, 58, 124, "Power input", "red", 42, "end")
    leader_badge(w, bx + 168, by + 18, 360, 112, "8 RJ45 + magnetics", "dark_gray", 64, "start")
    leader_badge(w, bx + 168, by + 52, 360, 200, "Link / Activity LEDs", "green", 64, "start")
    add_note_box(w, ["REFERENCE: 8-PORT SWITCH", "8 RJ45 CONNECTORS", "MAGNETICS PER PORT", "ASIC, EEPROM, CLOCK, LEDs", "SEPARATE CSE DRAFT 04"])


def nodemcu(w: DxfSvgWriter) -> None:
    left = [
        [seg("A0", "yellow", 22), seg("ADC0", "yellow", 28)],
        [seg("VU", "red", 20), seg("USB 5V", "red", 34)],
        [seg("GND", "black", 28)],
        [seg("3V3", "red", 24)],
        [seg("EN", "white", 20), seg("CHIP_EN", "cyan", 38)],
        [seg("RST", "white", 24), seg("RESET", "white", 32)],
        [seg("D0", "orange", 22), seg("GPIO16", "orange", 36), seg("RTC", "cyan", 22)],
        [seg("D5", "orange", 22), seg("GPIO14", "orange", 36), seg("SCLK", "cyan", 24)],
        [seg("D6", "orange", 22), seg("GPIO12", "orange", 36), seg("MISO", "cyan", 24)],
        [seg("D7", "orange", 22), seg("GPIO13", "orange", 36), seg("MOSI", "cyan", 25)],
        [seg("D8", "orange", 22), seg("GPIO15", "orange", 36), seg("CS", "cyan", 18)],
        [seg("D4", "orange", 22), seg("GPIO2", "orange", 32), seg("LED", "green", 22)],
        [seg("D3", "orange", 22), seg("GPIO0", "orange", 32), seg("BOOT", "cyan", 25)],
        [seg("D2", "orange", 22), seg("GPIO4", "orange", 32), seg("SDA", "cyan", 22)],
        [seg("D1", "orange", 22), seg("GPIO5", "orange", 32), seg("SCL", "cyan", 22)],
    ]
    right = [
        [seg("TX", "orange", 22), seg("GPIO1", "orange", 32), seg("UART", "cyan", 28)],
        [seg("RX", "orange", 22), seg("GPIO3", "orange", 32), seg("UART", "cyan", 28)],
        [seg("GPIO6", "orange", 32), seg("FLASH CLK", "gray", 44)],
        [seg("GPIO7", "orange", 32), seg("FLASH D0", "gray", 40)],
        [seg("GPIO8", "orange", 32), seg("FLASH D1", "gray", 40)],
        [seg("GPIO9", "orange", 32), seg("FLASH D2", "gray", 40)],
        [seg("GPIO10", "orange", 36), seg("FLASH D3", "gray", 40)],
        [seg("GPIO11", "orange", 36), seg("FLASH CMD", "gray", 44)],
        [seg("3V3", "red", 24), seg("LDO OUT", "gray", 36)],
        [seg("GND", "black", 28)],
        [seg("CH340", "gray", 34), seg("USB-UART", "cyan", 42)],
        [seg("TX LED", "green", 32), seg("CBUS1", "gray", 32)],
        [seg("RX LED", "green", 32), seg("CBUS0", "gray", 32)],
        [seg("FLASH", "white", 34), seg("BUTTON", "gray", 34)],
        [seg("RST", "white", 24), seg("BUTTON", "gray", 34)],
    ]
    draw_pinout_body(
        w,
        "ESP8266 NodeMCU - Detailed Pinout Draft",
        "NODEMCU ESP8266",
        "ESP-12E",
        "WiFi SoC",
        "dark_blue",
        left,
        right,
        ["BOARD: NODEMCU ESP8266", "DETAILED GPIO PINOUT", "UART / SPI / I2C MARKED", "POWER + LED + BUTTONS", "SEPARATE CSE DRAFT 05"],
        "MICRO USB  CH340  AMS1117",
    )


DRAWINGS = [
    ("01_Arduino_UNO_R3_CSE_Module5_Aayush", arduino),
    ("02_Raspberry_Pi4_CSE_Module5_Aayush", raspberry),
    ("03_WiFi_Router_CSE_Module5_Aayush", router),
    ("04_Network_Switch_8Port_CSE_Module5_Aayush", switch),
    ("05_NodeMCU_ESP8266_CSE_Module5_Aayush", nodemcu),
]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, draw in DRAWINGS:
        writer = DxfSvgWriter(name)
        writer.begin()
        draw(writer)
        writer.finish()
        writer.save(OUT)

    readme = OUT / "README.txt"
    readme.write_text(
        "CSE Module 5 Draft Board Layouts\n"
        "Name: Aayush Ate\n"
        "USN: 1BF25CS010\n"
        "Stream: Computer Science and Engineering\n\n"
        "Files are detailed pinout-style DXF 2D drafts with SVG previews.\n"
        "Open each DXF in Solid Edge Draft and save as .dft.\n"
        "Each drawing is a separate board/circuit layout; they are not merged into one circuit.\n",
        encoding="ascii",
    )

    zip_path = OUT.parent / "CSE_Module5_Aayush_DXF_Drafts.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(OUT.iterdir()):
            if path.is_file():
                zf.write(path, arcname=f"CSE_Module5_Aayush/{path.name}")
    print(f"Wrote {OUT}")
    print(f"Wrote {zip_path}")


if __name__ == "__main__":
    main()
