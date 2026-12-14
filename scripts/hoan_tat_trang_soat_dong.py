"""Đợi mẻ crop đủ 40 trang rồi tạo trang soát dòng đầy đủ."""

from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess
import sys
import time


def main():
    root = Path("data/test_ung_vien/nhan_dong_ung_vien")
    out = Path("output/bao_cao_hoan_thien_danh_gia/tu_dong_trang_soat_dong.json")
    deadline = time.monotonic() + 48 * 3600
    def save(status, **extra):
        value = {"status": status, "updated_at": datetime.now(timezone.utc).isoformat(), **extra}
        tmp = out.with_suffix(".dang_ghi")
        tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(out)
    while time.monotonic() < deadline:
        progress = json.loads((root / "tien_do.json").read_text(encoding="utf-8"))
        if progress["status"] == "DRAFT_PREPARED_REVIEW_REQUIRED":
            if progress["pages_done"] != 40:
                raise ValueError("Mẻ không đủ 40 trang đã soát; không gọi là trang soát đầy đủ")
            command = [sys.executable, "training/soat_nhan_dong.py", "tao", "--root", str(root)]
            subprocess.run(command, check=True)
            save("FULL_LINE_REVIEW_PAGE_READY", pages=progress["pages_done"], lines=progress["lines"],
                 page=str(root / "soat_dong.html"), frozen_test=False)
            return
        if progress["status"] == "FAILED_OR_INCOMPLETE":
            save("PREPARATION_FAILED", error=progress.get("error"))
            return
        save("WAITING_FOR_FULL_LINE_DRAFT", pages_done=progress["pages_done"], lines=progress["lines"])
        time.sleep(15)
    save("PREPARATION_NOT_READY_WAIT_LIMIT_REACHED")


if __name__ == "__main__":
    main()
