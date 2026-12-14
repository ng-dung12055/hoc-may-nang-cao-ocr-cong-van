"""In kết quả phân vùng khối trên toàn bộ dữ liệu kiểm thử thật, để soi bằng mắt.

    python services/ocr-service/tests/xem_phan_vung.py [tên-tệp]
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import layout  # noqa: E402

THU_MUC = pathlib.Path(__file__).parent / "fixtures"


def nap(duong_dan: pathlib.Path) -> list[layout.Hop]:
    du_lieu = json.loads(duong_dan.read_text(encoding="utf-8"))
    return [
        layout.Hop(
            x0=b["x0"], y0=b["y0"], x1=b["x1"], y1=b["y1"],
            cao=b["cropH"], rong=b["cropW"], chi_so=i,
            text=b.get("text", ""), prob=b.get("prob"),
        )
        for i, b in enumerate(du_lieu["boxes"])
    ], du_lieu


def main() -> None:
    loc = sys.argv[1] if len(sys.argv) > 1 else ""
    for duong_dan in sorted(THU_MUC.glob("*.json")):
        if loc and loc not in duong_dan.name:
            continue
        hops, du_lieu = nap(duong_dan)
        kq = layout.phan_vung(hops)
        print(f"\n{'=' * 78}\n{duong_dan.name}  ·  {du_lieu['pageWidth']}px  ·  {len(hops)} khung")
        print(f"  H={kq.don_vi.H:.0f}  W={kq.don_vi.W:.0f}  dải={len(kq.dais)}  "
              f"thân={[i for i, d in enumerate(kq.dais) if d.la_than]}  "
              f"đầy đủ={kq.day_du}{'  (' + kq.ly_do + ')' if kq.ly_do else ''}")
        for khoi in kq.khois:
            chu = " / ".join(h.text for h in khoi.hops)
            print(f"    {khoi.vai_tro:18s} {khoi.cot:10s} {chu[:88]}")


if __name__ == "__main__":
    main()
