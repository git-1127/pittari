# アプリのアイコン（PNG）を作るスクリプト。標準ライブラリだけで動く。
# 図柄は「まと（的）」。真ん中に当てる＝ぴったり、の意味。
# 使い方: python3 tools/make_icons.py
import math, struct, zlib, os

OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # リポジトリの直下
BLUE = (0x27, 0x5C, 0xB2)
WHITE = (255, 255, 255)
SS = 4  # ふちをなめらかにするため、1マスを 4x4 に分けて色を平均する


def color_at(x, y, n):
    c = n / 2
    d = math.hypot(x - c, y - c) / n
    # 外から：白い輪 → 青 → 白い輪 → 青 → 白い点
    if 0.30 <= d <= 0.36:
        return WHITE
    if 0.17 <= d <= 0.23:
        return WHITE
    if d <= 0.09:
        return WHITE
    return BLUE


def draw(n):
    px = []
    for y in range(n):
        row = []
        for x in range(n):
            acc = [0, 0, 0]
            for sy in range(SS):
                for sx in range(SS):
                    col = color_at(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS, n)
                    for i in range(3):
                        acc[i] += col[i]
            row.append(tuple(round(v / SS / SS) for v in acc))
        px.append(row)
    return px


def png(path, px):
    n = len(px)
    raw = b"".join(b"\x00" + bytes(v for p in row for v in p) for row in px)
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 2, 0, 0, 0)) \
        + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(data)


for size in (180, 192, 512):
    png(os.path.join(OUT, f"icon-{size}.png"), draw(size))
    print("作成:", f"icon-{size}.png")
