#!/usr/bin/env python3
"""TeleUploader — quét folder trên Mac, thống kê, upload lên Telegram có tổ chức,
tự split file lớn, upload xong thì chuyển file gốc vào Thùng rác.

Lệnh:
  python app.py login            đăng nhập Telegram (lần đầu)
  python app.py scan             thống kê folder, không upload
  python app.py upload [--dry-run]  upload 1 lượt
  python app.py watch            chạy liên tục, tự quét lại theo chu kỳ
  python app.py history          xem các file đã upload
  python app.py find "từ khoá"    tìm file trên Telegram (tên, folder, #hashtag)
  python app.py get <ID|tên>     tải về, tự ghép nếu file đã bị split
"""
from __future__ import annotations

import argparse
import asyncio
import fnmatch
import hashlib
import os
import platform
import re
import shutil
import sqlite3
import subprocess
import sys
import time
import unicodedata
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import yaml
from rich.console import Console
from rich.progress import (BarColumn, DownloadColumn, Progress, TextColumn,
                           TimeRemainingColumn, TransferSpeedColumn)
from rich.table import Table

HERE = Path(__file__).resolve().parent
CONFIG_PATH = HERE / "config.yaml"
DB_PATH = HERE / "state.db"
SPLIT_DIR = HERE / "_split_tmp"
SESSION = str(HERE / "teleuploader")

MiB = 1024 * 1024
# Giới hạn Telegram: 2000 MiB (thường), 4000 MiB (Premium). Chừa dư cho an toàn.
LIMIT_NORMAL = 1950 * MiB
LIMIT_PREMIUM = 3900 * MiB
CAPTION_MAX = 1024

console = Console()

CATEGORIES = {
    "video": {"mp4", "mov", "mkv", "avi", "m4v", "webm", "flv", "wmv", "ts"},
    "anh": {"jpg", "jpeg", "png", "heic", "gif", "webp", "raw", "cr2", "nef", "arw", "dng", "tiff", "bmp"},
    "nhac": {"mp3", "m4a", "wav", "flac", "aac", "ogg", "aiff"},
    "tailieu": {"pdf", "doc", "docx", "xls", "xlsx", "csv", "ppt", "pptx", "txt", "md", "pages", "numbers", "key", "epub"},
    "nen": {"zip", "rar", "7z", "tar", "gz", "bz2", "xz", "dmg", "iso", "pkg"},
    "code": {"py", "js", "ts", "html", "css", "json", "swift", "java", "c", "cpp", "go", "rs", "sql"},
}


def category_of(path: Path) -> str:
    ext = path.suffix.lower().lstrip(".")
    for cat, exts in CATEGORIES.items():
        if ext in exts:
            return cat
    return "khac"


def human(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if n < 1024 or unit == "TB":
            return f"{n:.1f} {unit}" if unit != "B" else f"{int(n)} B"
        n /= 1024
    return f"{n:.1f} TB"


def hashtag(text: str) -> str:
    tag = re.sub(r"[^\w]+", "_", text, flags=re.UNICODE).strip("_")
    return f"#{tag}" if tag else ""


# ---------------------------------------------------------------- config / db
def load_config() -> dict:
    if not CONFIG_PATH.exists():
        console.print(f"[red]Chưa có {CONFIG_PATH.name}.[/] Copy config.example.yaml thành config.yaml rồi điền api_id/api_hash.")
        sys.exit(1)
    cfg = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8")) or {}
    cfg.setdefault("target", "me")
    cfg.setdefault("premium", False)
    cfg.setdefault("move_to_trash", True)
    cfg.setdefault("min_file_age_seconds", 120)
    cfg.setdefault("ignore", [".*"])
    cfg.setdefault("send_as_document", True)
    cfg.setdefault("concurrency", 2)
    cfg.setdefault("watch_interval_seconds", 300)
    cfg["folders"] = [Path(os.path.expanduser(f)).resolve() for f in cfg.get("folders", [])]
    if not cfg["folders"]:
        console.print("[red]config.yaml chưa khai báo 'folders'.[/]")
        sys.exit(1)
    return cfg


def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.execute("""CREATE TABLE IF NOT EXISTS uploads(
        fingerprint TEXT PRIMARY KEY, path TEXT, root TEXT, rel TEXT, size INTEGER,
        parts INTEGER, message_ids TEXT, chat TEXT, uploaded_at TEXT, trashed INTEGER DEFAULT 0)""")
    return conn


def fingerprint(path: Path, size: int) -> str:
    """Nhận diện file theo tên + size + hash 1MB đầu/cuối (nhanh, không đọc cả file)."""
    h = hashlib.sha1(f"{path.name}|{size}".encode())
    with open(path, "rb") as f:
        h.update(f.read(MiB))
        if size > 2 * MiB:
            f.seek(-MiB, os.SEEK_END)
            h.update(f.read(MiB))
    return h.hexdigest()


# ---------------------------------------------------------------- scanning
@dataclass
class Item:
    path: Path
    root: Path
    size: int
    mtime: float

    @property
    def rel(self) -> Path:
        return self.path.relative_to(self.root)

    @property
    def folder_parts(self) -> list[str]:
        return [self.root.name, *self.rel.parent.parts]


def is_ignored(name: str, patterns: list[str]) -> bool:
    return any(fnmatch.fnmatch(name, p) for p in patterns)


def scan(cfg: dict) -> tuple[list[Item], list[Item]]:
    """Trả về (file sẵn sàng, file đang bị bỏ qua vì mới sửa)."""
    ready, fresh = [], []
    now = time.time()
    for root in cfg["folders"]:
        if not root.exists():
            console.print(f"[yellow]Không thấy folder:[/] {root}")
            continue
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = sorted(d for d in dirnames if not is_ignored(d, cfg["ignore"]))
            for name in sorted(filenames):
                if is_ignored(name, cfg["ignore"]):
                    continue
                p = Path(dirpath) / name
                try:
                    st = p.stat()
                except OSError:
                    continue
                if st.st_size == 0:
                    continue
                item = Item(p, root, st.st_size, st.st_mtime)
                (fresh if now - st.st_mtime < cfg["min_file_age_seconds"] else ready).append(item)
    return ready, fresh


def print_stats(items: list[Item], fresh: list[Item], limit: int) -> None:
    by_folder: dict[str, list[Item]] = defaultdict(list)
    by_cat: dict[str, list[Item]] = defaultdict(list)
    for it in items:
        by_folder["/".join(it.folder_parts)].append(it)
        by_cat[category_of(it.path)].append(it)

    t = Table(title="Thống kê theo folder", show_lines=False)
    t.add_column("Folder")
    t.add_column("Số file", justify="right")
    t.add_column("Dung lượng", justify="right")
    t.add_column("Cần split", justify="right")
    for folder, its in sorted(by_folder.items()):
        big = sum(1 for i in its if i.size > limit)
        t.add_row(folder, str(len(its)), human(sum(i.size for i in its)), str(big) if big else "-")
    console.print(t)

    c = Table(title="Thống kê theo loại")
    c.add_column("Loại")
    c.add_column("Số file", justify="right")
    c.add_column("Dung lượng", justify="right")
    for cat, its in sorted(by_cat.items(), key=lambda kv: -sum(i.size for i in kv[1])):
        c.add_row(cat, str(len(its)), human(sum(i.size for i in its)))
    console.print(c)

    total = sum(i.size for i in items)
    big = [i for i in items if i.size > limit]
    console.print(f"[bold]Tổng:[/] {len(items)} file, {human(total)}. "
                  f"File > {human(limit)} sẽ split: {len(big)}.")
    if fresh:
        console.print(f"[yellow]{len(fresh)} file vừa được sửa gần đây, tạm bỏ qua (có thể đang copy dở).[/]")


def save_report(items: list[Item]) -> Path:
    out = HERE / "reports"
    out.mkdir(exist_ok=True)
    path = out / f"scan_{datetime.now():%Y%m%d_%H%M%S}.csv"
    with open(path, "w", encoding="utf-8-sig") as f:
        f.write("folder,file,loai,size_bytes,size,modified\n")
        for it in items:
            row = ["/".join(it.folder_parts), it.path.name, category_of(it.path), str(it.size),
                   human(it.size), datetime.fromtimestamp(it.mtime).strftime("%Y-%m-%d %H:%M")]
            f.write(",".join('"' + v.replace('"', '""') + '"' for v in row) + "\n")
    return path


# ---------------------------------------------------------------- caption / split
def build_caption(it: Item, part: int = 0, total_parts: int = 1) -> str:
    folder = " / ".join(it.folder_parts)
    tags = " ".join(filter(None, [*(hashtag(p) for p in it.folder_parts), f"#{category_of(it.path)}"]))
    lines = [f"📁 {folder}", f"📄 {it.path.name}"]
    meta = f"💾 {human(it.size)} · 🗓 {datetime.fromtimestamp(it.mtime):%d/%m/%Y}"
    if total_parts > 1:
        meta += f" · 🧩 phần {part}/{total_parts}"
    lines.append(meta)
    if total_parts > 1 and part == total_parts:
        lines.append(f"Ghép lại trên Mac: cat \"{it.path.name}\".part* > \"{it.path.name}\"")
    lines.append(tags)
    cap = "\n".join(lines)
    return cap if len(cap) <= CAPTION_MAX else cap[:CAPTION_MAX - 1] + "…"


def split_file(it: Item, limit: int) -> list[Path]:
    """Cắt file thành các phần .part001, .part002... (ghép bằng `cat`)."""
    n_parts = -(-it.size // limit)
    workdir = SPLIT_DIR / hashlib.sha1(str(it.path).encode()).hexdigest()[:12]
    workdir.mkdir(parents=True, exist_ok=True)
    free = shutil.disk_usage(workdir).free
    if free < it.size + 512 * MiB:
        raise RuntimeError(f"Không đủ dung lượng trống để split ({human(free)} < {human(it.size)})")
    parts = []
    buf = 8 * MiB
    with open(it.path, "rb") as src:
        for i in range(1, n_parts + 1):
            part = workdir / f"{it.path.name}.part{i:03d}"
            expected = min(limit, it.size - (i - 1) * limit)
            if part.exists() and part.stat().st_size == expected:  # đã cắt từ lần chạy trước
                src.seek(expected, os.SEEK_CUR)
            else:
                with open(part, "wb") as dst:
                    left = expected
                    while left:
                        chunk = src.read(min(buf, left))
                        if not chunk:
                            raise IOError("File bị thay đổi trong lúc split")
                        dst.write(chunk)
                        left -= len(chunk)
            parts.append(part)
    return parts


# ---------------------------------------------------------------- trash
def move_to_trash(path: Path) -> None:
    if platform.system() == "Darwin":
        # Dùng Finder để file vào Thùng rác đúng chuẩn, có thể "Put Back".
        # Đường dẫn truyền qua tham số (argv) → không lo ký tự đặc biệt trong tên file.
        script = ('on run argv\n'
                  'set f to POSIX file (item 1 of argv)\n'
                  'tell application "Finder" to delete f\n'
                  'end run')
        r = subprocess.run(["osascript", "-e", script, str(path)], capture_output=True, text=True)
        if r.returncode == 0 or not path.exists():
            return
    from send2trash import send2trash  # Finder bị chặn quyền Automation → dùng cách khác, vẫn vào Thùng rác
    send2trash(str(path))


def cleanup_empty_dirs(root: Path) -> None:
    for dirpath, _, _ in sorted(os.walk(root), key=lambda x: -len(x[0])):
        d = Path(dirpath)
        if d == root:
            continue
        leftovers = [p for p in d.iterdir() if p.name != ".DS_Store"]
        if not leftovers:
            try:
                (d / ".DS_Store").unlink(missing_ok=True)
                d.rmdir()
            except OSError:
                pass


# ---------------------------------------------------------------- telegram
def proxy_kwargs(cfg: dict) -> dict:
    """Proxy cho Telegram (khi bị nhà mạng chặn). Hỗ trợ:
    socks5://[user:pass@]host:port · http://host:port · tg://proxy?server=…&port=…&secret=… (MTProxy)."""
    from urllib.parse import parse_qs, urlparse
    raw = str(cfg.get("proxy") or "").strip()
    if not raw:
        return {}
    u = urlparse(raw)
    if u.scheme in ("tg", "https") and "secret" in u.query:  # link MTProxy: tg://proxy?… hoặc https://t.me/proxy?…
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        from telethon import connection
        return {"connection": connection.ConnectionTcpMTProxyRandomizedIntermediate,
                "proxy": (q["server"], int(q["port"]), q["secret"])}
    if u.scheme in ("socks5", "socks4", "http"):
        p = {"proxy_type": u.scheme, "addr": u.hostname, "port": u.port, "rdns": True}
        if u.username:
            p.update(username=u.username, password=u.password or "")
        return {"proxy": p}
    raise ValueError("Proxy không hợp lệ — dùng socks5://host:port, http://host:port hoặc link MTProxy (tg://proxy?…)")


async def get_client(cfg: dict):
    from telethon import TelegramClient
    client = TelegramClient(SESSION, int(cfg["api_id"]), cfg["api_hash"],
                            device_model="Media Hub Mac", connection_retries=10, retry_delay=5, **proxy_kwargs(cfg))
    await client.start()
    return client


async def resolve_target(client, target):
    if isinstance(target, str) and re.fullmatch(r"-?\d+", target):
        target = int(target)
    return await client.get_entity(target)


async def send_with_retry(client, entity, file: Path, caption: str, cfg: dict, progress, task):
    from telethon.errors import FloodWaitError
    for attempt in range(1, 6):
        try:
            def cb(sent, total):
                progress.update(task, completed=sent, total=total)
            return await client.send_file(entity, str(file), caption=caption, force_document=cfg["send_as_document"],
                                          progress_callback=cb, part_size_kb=512, supports_streaming=True)
        except FloodWaitError as e:
            console.print(f"[yellow]Telegram yêu cầu chờ {e.seconds}s…[/]")
            await asyncio.sleep(e.seconds + 2)
        except (ConnectionError, OSError, asyncio.TimeoutError) as e:
            wait = 10 * attempt
            console.print(f"[yellow]Lỗi mạng ({e}); thử lại sau {wait}s (lần {attempt}/5)[/]")
            await asyncio.sleep(wait)
    raise RuntimeError(f"Upload thất bại sau nhiều lần thử: {file.name}")


async def upload_one(client, entity, it: Item, cfg: dict, limit: int, conn, progress, sem, results):
    async with sem:
        try:
            fp = await asyncio.to_thread(fingerprint, it.path, it.size)
        except OSError as e:
            results["failed"].append((it, str(e)))
            return
        row = conn.execute("SELECT message_ids FROM uploads WHERE fingerprint=?", (fp,)).fetchone()
        if row:
            console.print(f"[dim]Đã up trước đó, bỏ qua upload: {it.rel}[/]")
            if cfg["move_to_trash"]:
                await asyncio.to_thread(move_to_trash, it.path)
            results["skipped"].append(it)
            return

        task = progress.add_task(str(it.rel)[:50], total=it.size)
        try:
            files = [it.path]
            if it.size > limit:
                progress.update(task, description=f"✂️ split {it.path.name[:40]}")
                files = await asyncio.to_thread(split_file, it, limit)
            msg_ids = []
            for i, f in enumerate(files, 1):
                progress.update(task, description=f"{it.path.name[:40]} ({i}/{len(files)})", completed=0)
                msg = await send_with_retry(client, entity, f, build_caption(it, i, len(files)), cfg, progress, task)
                msg_ids.append(msg.id)
            conn.execute("INSERT OR REPLACE INTO uploads VALUES(?,?,?,?,?,?,?,?,?,0)",
                         (fp, str(it.path), str(it.root), str(it.rel), it.size, len(files),
                          ",".join(map(str, msg_ids)), str(cfg["target"]), datetime.now().isoformat(timespec="seconds")))
            conn.commit()
            if len(files) > 1:
                shutil.rmtree(files[0].parent, ignore_errors=True)
            if cfg["move_to_trash"]:
                await asyncio.to_thread(move_to_trash, it.path)
                conn.execute("UPDATE uploads SET trashed=1 WHERE fingerprint=?", (fp,))
                conn.commit()
            results["done"].append((it, msg_ids))
        except Exception as e:  # noqa: BLE001 — ghi lại lỗi, tiếp tục file khác
            results["failed"].append((it, str(e)))
            console.print(f"[red]Lỗi {it.rel}: {e}[/]")
        finally:
            progress.remove_task(task)


def message_link(entity, msg_id: int) -> str | None:
    if entity is None or entity.__class__.__name__ == "User":
        return None  # chat riêng / bot / Saved Messages không có link tới từng tin
    username = getattr(entity, "username", None)
    if username:
        return f"https://t.me/{username}/{msg_id}"
    if entity.__class__.__name__ == "Channel":
        return f"https://t.me/c/{entity.id}/{msg_id}"
    return None


async def send_summary(client, entity, results) -> None:
    done = results["done"]
    if not done:
        return
    by_folder: dict[str, list] = defaultdict(list)
    for it, ids in done:
        by_folder[" / ".join(it.folder_parts)].append((it, ids))
    lines = [f"📊 Tổng kết upload {datetime.now():%d/%m/%Y %H:%M}",
             f"✅ {len(done)} file · {human(sum(i.size for i, _ in done))}"]
    if results["failed"]:
        lines.append(f"❌ {len(results['failed'])} file lỗi (sẽ thử lại lượt sau)")
    for folder, its in sorted(by_folder.items()):
        lines.append(f"\n📁 {folder}")
        for it, ids in its:
            link = message_link(entity, ids[0])
            name = f"[{it.path.name}]({link})" if link else it.path.name
            extra = f" ({len(ids)} phần)" if len(ids) > 1 else ""
            lines.append(f"• {name} — {human(it.size)}{extra}")
    text = "\n".join(lines)
    for i in range(0, len(text), 4000):  # giới hạn 4096 ký tự/tin
        await client.send_message(entity, text[i:i + 4000], link_preview=False)


async def run_upload(cfg: dict, dry_run: bool = False) -> None:
    limit = LIMIT_PREMIUM if cfg["premium"] else LIMIT_NORMAL
    items, fresh = scan(cfg)
    print_stats(items, fresh, limit)
    if not items:
        console.print("Không có file nào cần upload.")
        return
    # Thứ tự logic: theo folder rồi tên file, để tin nhắn trong Telegram xếp đúng cây thư mục.
    items.sort(key=lambda i: (str(i.root), str(i.rel.parent), i.path.name.lower()))
    if dry_run:
        console.print("\n[bold]Dry-run — caption mẫu:[/]")
        for it in items[:5]:
            n = -(-it.size // limit)
            console.print(f"[cyan]{build_caption(it, 1, n)}[/]\n")
        return

    conn = db()
    client = await get_client(cfg)
    try:
        entity = await resolve_target(client, cfg["target"])
        results = {"done": [], "failed": [], "skipped": []}
        sem = asyncio.Semaphore(max(1, int(cfg["concurrency"])))
        columns = (TextColumn("{task.description}"), BarColumn(), DownloadColumn(),
                   TransferSpeedColumn(), TimeRemainingColumn())
        with Progress(*columns, console=console) as progress:
            # Chia theo folder: các folder xong lần lượt, trong folder thì song song.
            groups: dict[str, list[Item]] = defaultdict(list)
            for it in items:
                groups["/".join(it.folder_parts)].append(it)
            for _, group in groups.items():
                await asyncio.gather(*(upload_one(client, entity, it, cfg, limit, conn, progress, sem, results)
                                       for it in group))
        if cfg["move_to_trash"]:
            for root in cfg["folders"]:
                if root.exists():
                    cleanup_empty_dirs(root)
        await send_summary(client, entity, results)
        console.print(f"[green]Xong:[/] {len(results['done'])} upload, {len(results['skipped'])} đã có, "
                      f"[red]{len(results['failed'])} lỗi[/]")
        notify_mac("Media Hub", f"Đã upload {len(results['done'])} file, lỗi {len(results['failed'])}")
    finally:
        await client.disconnect()
        conn.close()


def notify_mac(title: str, text: str) -> None:
    if platform.system() == "Darwin":
        clean = lambda x: x.replace("\\", "").replace('"', "'")
        subprocess.run(["osascript", "-e", f'display notification "{clean(text)}" with title "{clean(title)}"'],
                       capture_output=True)


# ---------------------------------------------------------------- tìm & tải lại
APP_PART_RE = re.compile(r"🧩 phần (\d+)/(\d+)")
# Bot tải lên của web elevaTO ghi "tên file — phần 2/34", file đặt tên "tên file.002"
BOT_PART_RE = re.compile(r"^(.+) — phần (\d+)/(\d+)$")
PART_SUFFIX_RE = re.compile(r"\.(?:part)?(\d{3})$")
SEARCH_MSGS = 1000      # số tin nhắn tối đa đọc cho mỗi lượt tìm (1 file 650MB của bot đã là 34 tin)
SEARCH_SPLIT = 40       # số file bị chia phần tối đa được dò đủ phần trong một lượt tìm


def caption_info(msg) -> tuple[str, int, int]:
    """(tên file gốc, phần, tổng số phần) — đọc được file do app này up, do bot web up, và file thường.
    Chỉ coi là file bị chia khi ghi chú đúng mẫu VÀ đuôi file (.002 / .part002) khớp số phần: video bài giảng
    ghi "phần 1/5" là file trọn vẹn, không được đem ghép."""
    lines = (msg.message or "").splitlines()
    fname = (msg.file.name if msg.file else None) or ""
    name = next((l[2:].strip() for l in lines if l.startswith("📄")), None)
    suffix, part, total = PART_SUFFIX_RE.search(fname), 1, 1
    if suffix and lines:
        bot = BOT_PART_RE.match(lines[0].strip())
        mine = APP_PART_RE.search(msg.message) if name else None
        got = (name, int(mine[1]), int(mine[2])) if mine else (bot[1], int(bot[2]), int(bot[3])) if bot else None
        if got and got[2] > 1 and 1 <= got[1] <= got[2] and got[1] % 1000 == int(suffix[1]):
            name, part, total = got
    name = name or fname or f"file_{msg.id}{(msg.file.ext if msg.file else '') or ''}"
    return unicodedata.normalize("NFC", name), part, total


def caption_folder(msg) -> str:
    return next((l[2:].strip() for l in (msg.message or "").splitlines() if l.startswith("📁")), "")


def split_sig(msg) -> tuple:
    """Dấu nhận dạng file bị chia: cùng tên nhưng khác folder / dung lượng / ngày (app có ghi) là file khác nhau."""
    name, _, total = caption_info(msg)
    meta = next((l.split(" · 🧩")[0] for l in (msg.message or "").splitlines() if l.startswith("💾")), "")
    return msg.chat_id, name, total, caption_folder(msg), meta


@dataclass
class Found:
    """Một lần upload của một file: các phần nằm trong cùng một cuộc trò chuyện."""
    chat_id: int
    name: str
    total: int
    parts: dict   # số phần → tin nhắn
    ids: set      # mọi tin nhắn thuộc lần upload này, kể cả phần bị gửi lặp

    @property
    def msgs(self) -> list:
        return [self.parts[i] for i in sorted(self.parts)]

    @property
    def key(self) -> str:
        """Mã để tải: ID tin nhắn chỉ duy nhất trong một cuộc trò chuyện nên phải kèm ID cuộc trò chuyện."""
        return f"{self.chat_id}:{self.msgs[0].id}"

    @property
    def size(self) -> int:
        return sum(m.file.size or 0 for m in self.msgs)

    @property
    def date(self):
        return max(m.date for m in self.msgs)


def split_uploads(msgs) -> list[Found]:
    """Tách các phần cùng tên thành từng lần upload, để không ghép phần của lần này vào lần khác.
    Trong một lần, các phần có thể lộn xộn (2, 1, 3…) hoặc bị bot gửi lặp khi mạng lỗi."""
    runs: list[Found] = []
    last = None
    for m in sorted(msgs, key=lambda m: m.id):
        name, part, total = caption_info(m)
        run = runs[-1] if runs else None
        new = run is None or (m.date - last).total_seconds() > 24 * 3600   # vé tải của bot chỉ sống 24 giờ
        if not new and part in run.parts:
            # Gửi lặp thì lặp phần vừa gửi; quay về phần đầu, hoặc đã đủ bộ, là bắt đầu lần upload mới
            new = len(run.parts) == total or part < max(run.parts) - 3
        if new:
            run = Found(m.chat_id, name, total, {}, set())
            runs.append(run)
        run.parts[part] = m
        run.ids.add(m.id)
        last = m.date
    out: list[Found] = []
    for r in runs:
        prev = out[-1] if out else None
        if (prev and len(prev.parts) == prev.total and len(r.parts) <= 3 and len(r.parts) < r.total
                and min(r.parts) > max(1, r.total - 4) and all(m.file.size == prev.parts[i].file.size for i, m in r.parts.items())):
            prev.ids |= r.ids   # vài phần cuối bị gửi lặp sau khi đã đủ bộ
            continue
        out.append(r)
    return out


async def find_uploads(client, chat, hits: list) -> list[Found]:
    """Từ vài phần đã thấy (cùng split_sig) → đủ các phần của mọi lần upload. Kết quả tìm kiếm của Telegram hay
    thiếu, nên ngoài tìm theo tên còn đọc các tin nhắn xung quanh (các phần được gửi gần nhau)."""
    sig = split_sig(hits[0])
    _, name, total, *_ = sig
    seen = {m.id: m for m in hits}

    async def read(**kw):
        async for m in client.iter_messages(chat, **kw):
            if m.file and split_sig(m) == sig:
                seen[m.id] = m

    await read(search=name, limit=max(500, min(total * 10, 5000)))
    near = min(total * 2 + 200, 3000)
    done: set[int] = set()
    for _ in range(5):   # mỗi vòng đọc quanh những lần upload còn thiếu phần
        todo = {i for r in split_uploads(seen.values()) if len(r.parts) < r.total for i in (min(r.ids), max(r.ids))} - done
        if not todo:
            break
        for i in sorted(todo):
            done.add(i)
            await read(max_id=i, limit=near)
            await read(min_id=i, limit=near, reverse=True)
    return split_uploads(seen.values())


async def search_everywhere(client, query: str, flt, limit: int) -> tuple[list, bool]:
    """Tìm trong mọi cuộc trò chuyện. Trả (tin nhắn, còn nữa không). Tự lật trang vì iter_messages(None) của
    Telethon hỏng khi Telegram không gửi next_rate, và dừng sớm khi gặp kênh ít tin nhắn."""
    from telethon import utils
    from telethon.errors import RPCError
    from telethon.tl.functions.messages import SearchGlobalRequest
    from telethon.tl.types import InputPeerEmpty, MessageEmpty
    from telethon.tl.types.messages import Messages
    out, seen = [], set()
    rate, peer, last_id = 0, InputPeerEmpty(), 0
    while len(out) < limit:
        try:
            r = await client(SearchGlobalRequest(q=query, filter=flt, min_date=None, max_date=None, offset_rate=rate,
                                                 offset_peer=peer, offset_id=last_id, limit=100))
        except (RPCError, ConnectionError) as e:
            if not out:
                raise
            console.print(f"[yellow]Tìm được một phần rồi Telegram báo lỗi: {e}[/]")
            return out, True
        ents = {utils.get_peer_id(x): x for x in [*r.users, *r.chats]}
        batch = [m for m in r.messages if not isinstance(m, MessageEmpty)]
        fresh = 0
        for m in batch:
            m._finish_init(client, ents, None)
            if (m.chat_id, m.id) not in seen:
                seen.add((m.chat_id, m.id))
                out.append(m)
                fresh += 1
        if not fresh or isinstance(r, Messages) or batch[-1].chat_id not in ents:
            return out, False
        rate = getattr(r, "next_rate", None) or int(batch[-1].date.timestamp())
        peer, last_id = utils.get_input_peer(ents[batch[-1].chat_id]), batch[-1].id
    return out, True


async def search_files(client, entity, query: str) -> tuple[list[Found], bool]:
    """Tìm file trong nơi lưu đã chọn (entity) và mọi cuộc trò chuyện. Trả (mới nhất trước, còn nữa không)."""
    from telethon.tl.types import InputMessagesFilterDocument, InputMessagesFilterVideo
    hits: dict[tuple, object] = {}
    more = False
    if entity is not None:
        n = 0
        async for m in client.iter_messages(entity, search=query, limit=SEARCH_MSGS):
            hits[(m.chat_id, m.id)] = m
            n += 1
        more = n >= SEARCH_MSGS
    for flt in (InputMessagesFilterDocument(), InputMessagesFilterVideo()):
        found, left = await search_everywhere(client, query, flt, SEARCH_MSGS)
        more = more or left
        for m in found:
            hits.setdefault((m.chat_id, m.id), m)

    out, split = [], defaultdict(list)
    for m in hits.values():
        if not m.file:
            continue
        name, part, total = caption_info(m)
        if total == 1:   # mỗi tin nhắn là một file riêng, kể cả khi trùng tên
            out.append(Found(m.chat_id, name, 1, {1: m}, {m.id}))
        else:
            split[split_sig(m)].append(m)
    groups = sorted(split.values(), key=lambda g: max(m.date for m in g), reverse=True)
    more = more or len(groups) > SEARCH_SPLIT
    for g in groups[:SEARCH_SPLIT]:
        out += await find_uploads(client, await g[0].get_input_chat(), g)
    return sorted(out, key=lambda f: f.date, reverse=True), more


def chat_title(msg) -> str:
    """Tên cuộc trò chuyện chứa tin nhắn, để biết file nằm ở đâu."""
    chat = msg.chat
    if chat is None:
        return ""
    if getattr(chat, "is_self", False):
        return "Saved Messages"
    return getattr(chat, "title", None) or " ".join(
        filter(None, [getattr(chat, "first_name", None), getattr(chat, "last_name", None)])) or "Không tên"


def safe_name(name: str) -> str:
    """Tên file lấy từ tin nhắn (có thể do người khác gửi) → bỏ đường dẫn, ký tự lạ, tên quá dài."""
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).replace("/", "_").replace("\\", "_").replace(":", "_").strip()
    name = name.lstrip(".") or "file"
    stem, ext = os.path.splitext(name)
    if len(ext.encode()) > 20:   # "Bài 1. Giới thiệu…" không phải đuôi file
        stem, ext = name, ""
    while len((stem + ext).encode()) > 200:
        stem = stem[:-1]
    return stem + ext


async def run_find(cfg: dict, query: str) -> None:
    client = await get_client(cfg)
    try:
        entity = await resolve_target(client, cfg["target"])
        found, more = await search_files(client, entity, query)
        if not found:
            console.print(f"Không tìm thấy “{query}” trên Telegram.")
            return
        t = Table(title=f"Kết quả “{query}” trên Telegram")
        for col in ("Mã", "File", "Nơi lưu", "Size", "Phần", "Ngày up", "Link"):
            t.add_column(col, overflow="fold")
        for f in found:
            first = f.msgs[0]
            parts = f"{len(f.parts)}/{f.total}" + (" [red]thiếu[/]" if len(f.parts) < f.total else "")
            where = " · ".join(filter(None, [chat_title(first), caption_folder(first)]))
            t.add_row(f.key, f.name, where, human(f.size), parts,
                      f"{first.date.astimezone():%d/%m/%Y}", message_link(first.chat, first.id) or "")
        console.print(t)
        if more:
            console.print("[yellow]Còn kết quả chưa hiện — gõ tên cụ thể hơn.[/]")
        console.print("Tải về: [cyan]./run.sh get -- <Mã>[/] hoặc [cyan]./run.sh get \"tên file\"[/]")
    finally:
        await client.disconnect()


async def fetch_file(client, entity, key: str, out_dir: Path, progress) -> Path:
    """Tải 1 file theo mã "<chat>:<tin nhắn>", ID tin nhắn trong nơi lưu, hoặc tên. Tự ghép nếu bị split.
    Lỗi → ValueError."""
    m = re.fullmatch(r"(?:(-?\d+):)?(\d+)", key)
    if m:
        chat = await client.get_input_entity(int(m[1])) if m[1] else entity
        msg = await client.get_messages(chat, ids=int(m[2]))
        if not msg or not msg.file:
            raise ValueError(f"Tin nhắn {key} không có file (có thể đã bị xoá).")
        name, _, total = caption_info(msg)
        found = Found(msg.chat_id, name, 1, {1: msg}, {msg.id})
        if total > 1:
            found = next(f for f in await find_uploads(client, chat, [msg]) if msg.id in f.ids)
    else:
        hits, _ = await search_files(client, entity, key)
        hits = [f for f in hits if f.name.lower() == unicodedata.normalize("NFC", key).lower()] or hits
        if len(hits) != 1:
            raise ValueError(f"Có {len(hits)} file khớp — hãy tìm rồi tải theo mã.")
        found = hits[0]
    msgs, name = found.msgs, found.name
    if len(msgs) < found.total:
        missing = [str(i) for i in range(1, found.total + 1) if i not in found.parts]
        raise ValueError(f"{name}: mới có {len(msgs)}/{found.total} phần, thiếu phần {', '.join(missing[:10])}"
                         + ("…" if len(missing) > 10 else "") + ". Có thể đang gửi dở — đợi gửi xong rồi tải lại.")
    sizes = [x.file.size or 0 for x in msgs]
    if len(set(sizes[:-1])) > 1 or sizes[-1] > sizes[0]:
        raise ValueError(f"{name}: các phần không cùng một lần chia (dung lượng lệch nhau) nên không ghép để tránh hỏng file.")

    out_dir.mkdir(parents=True, exist_ok=True)
    tmp = SPLIT_DIR / f"dl_{found.chat_id}_{msgs[0].id}"
    tmp.mkdir(parents=True, exist_ok=True)
    need = sum(sizes) * (2 if len(msgs) > 1 else 1) - sum(f.stat().st_size for f in tmp.iterdir())
    if shutil.disk_usage(tmp).free < need + 256 * MiB:
        raise ValueError(f"Ổ đĩa không đủ chỗ: cần trống khoảng {human(need)} để tải và ghép {name}.")
    paths = []
    for n, x in enumerate(msgs, 1):
        target = tmp / f"{x.id}.bin"
        if not (target.exists() and target.stat().st_size == x.file.size):  # phần tải xong rồi thì khỏi tải lại
            label = f"{name[:40]} ({n}/{len(msgs)})" if len(msgs) > 1 else name[:50]
            task = progress.add_task(label, total=x.file.size)
            part_f = target.with_suffix(".tmp")
            try:
                # Đưa file đã mở sẵn: nếu đưa đường dẫn, Telethon tự gắn thêm đuôi (.mp4, .001…) làm lạc mất file
                with open(part_f, "wb") as fh:
                    await client.download_media(x, file=fh, progress_callback=lambda d, t_, k=task: progress.update(
                        k, completed=d, total=t_))
            finally:
                progress.remove_task(task)
            got = part_f.stat().st_size
            if x.file.size and got != x.file.size:
                raise ValueError(f"{name}: phần {n} tải thiếu ({human(got)}/{human(x.file.size)}). Bấm Tải về lần nữa để tải tiếp.")
            part_f.replace(target)
        paths.append(target)

    dest = _reserve(out_dir, safe_name(name))
    try:
        await asyncio.to_thread(_join_parts, paths, dest, f"{found.chat_id}_{msgs[0].id}")
    except BaseException:
        dest.unlink(missing_ok=True)
        raise
    shutil.rmtree(tmp, ignore_errors=True)
    return dest


def _reserve(out_dir: Path, name: str) -> Path:
    """Giữ chỗ một tên file chưa ai dùng (2 file trùng tên tải cùng lúc không ghi đè nhau)."""
    p, i = Path(name), 0
    while True:
        dest = out_dir / (f"{p.stem} ({i}){p.suffix}" if i else name)
        try:
            dest.open("xb").close()
            return dest
        except FileExistsError:
            i += 1


def _join_parts(paths: list[Path], dest: Path, tag: str) -> None:
    if len(paths) == 1:
        shutil.move(str(paths[0]), str(dest))
        return
    half = dest.with_name(f".dang-ghep-{tag}")  # ghép xong mới đổi tên → không để lại file cụt
    try:
        with open(half, "wb") as out:
            for p in paths:
                with open(p, "rb") as src:
                    shutil.copyfileobj(src, out, 8 * MiB)
        half.replace(dest)
    finally:
        half.unlink(missing_ok=True)


async def run_get(cfg: dict, key: str, out_dir: Path) -> None:
    client = await get_client(cfg)
    try:
        entity = await resolve_target(client, cfg["target"])
        columns = (TextColumn("{task.description}"), BarColumn(), DownloadColumn(),
                   TransferSpeedColumn(), TimeRemainingColumn())
        with Progress(*columns, console=console) as progress:
            try:
                dest = await fetch_file(client, entity, key, out_dir, progress)
            except ValueError as e:
                console.print(f"[red]{e}[/]")
                return
        console.print(f"[green]Đã tải:[/] {dest} ({human(dest.stat().st_size)})")
        if platform.system() == "Darwin":
            subprocess.run(["open", "-R", str(dest)])  # hiện file trong Finder
    finally:
        await client.disconnect()


# ---------------------------------------------------------------- commands
def cmd_history() -> None:
    conn = db()
    t = Table(title="Lịch sử upload")
    for col in ("Thời gian", "File", "Size", "Phần", "Trash"):
        t.add_column(col)
    for when, rel, root, size, parts, trashed in conn.execute(
            "SELECT uploaded_at, rel, root, size, parts, trashed FROM uploads ORDER BY uploaded_at DESC LIMIT 200"):
        t.add_row(when, f"{Path(root).name}/{rel}", human(size), str(parts), "✓" if trashed else "")
    console.print(t)


def main() -> None:
    ap = argparse.ArgumentParser(description="Tự động upload file lên Telegram")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("login")
    sub.add_parser("scan")
    up = sub.add_parser("upload")
    up.add_argument("--dry-run", action="store_true", help="chỉ xem trước, không upload")
    sub.add_parser("watch")
    sub.add_parser("history")
    fd = sub.add_parser("find", help="tìm file đã up trên Telegram")
    fd.add_argument("query")
    gt = sub.add_parser("get", help="tải file về (tự ghép nếu bị split)")
    gt.add_argument("key", help="mã file (từ lệnh find) hoặc tên file")
    gt.add_argument("--to", type=Path, default=Path("~/Downloads/MediaHub").expanduser())
    args = ap.parse_args()

    if args.cmd == "history":
        return cmd_history()
    cfg = load_config()
    if args.cmd == "login":
        async def _login():
            c = await get_client(cfg)
            me = await c.get_me()
            console.print(f"[green]Đăng nhập OK:[/] {me.first_name} (@{me.username}) · Premium: {bool(me.premium)}")
            await c.disconnect()
        asyncio.run(_login())
    elif args.cmd == "scan":
        items, fresh = scan(cfg)
        print_stats(items, fresh, LIMIT_PREMIUM if cfg["premium"] else LIMIT_NORMAL)
        console.print(f"Đã lưu báo cáo CSV: {save_report(items)}")
    elif args.cmd == "upload":
        asyncio.run(run_upload(cfg, args.dry_run))
    elif args.cmd == "find":
        asyncio.run(run_find(cfg, args.query))
    elif args.cmd == "get":
        asyncio.run(run_get(cfg, args.key, args.to.expanduser()))
    elif args.cmd == "watch":
        console.print(f"[bold]Watch mode[/] — quét mỗi {cfg['watch_interval_seconds']}s. Ctrl+C để dừng.")
        while True:
            try:
                asyncio.run(run_upload(cfg))
            except KeyboardInterrupt:
                break
            except Exception as e:  # noqa: BLE001
                console.print(f"[red]Lỗi lượt chạy: {e}[/]")
            try:
                time.sleep(cfg["watch_interval_seconds"])
            except KeyboardInterrupt:
                break


if __name__ == "__main__":
    main()
