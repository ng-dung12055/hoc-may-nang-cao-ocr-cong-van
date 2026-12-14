"""Tinh chỉnh VietOCR trên ảnh dòng cắt từ công văn scan THẬT.

    python training/tinh_chinh.py --so-buoc 12000

Rồi đo lại bằng ĐÚNG tập kiểm định đã dùng làm mốc:

    python training/do_moc.py --tap training/du_lieu/kiem_dinh_that \\
        --trong-so training/ket_qua/vgg_transformer_hanhchinh.pth

BA ĐIỀU DỄ LÀM HỎNG CẢ BUỔI HUẤN LUYỆN, đã chặn sẵn ở đây:

· Tốc độ học quá cao sẽ xoá mất thứ mô hình nền đã biết về hình dạng chữ Việt
  (quên thảm hoạ). Mô hình nền học từ hàng triệu ảnh; ở đây chỉ có vài chục nghìn,
  nên việc cần làm là NẮN nhẹ chứ không phải dạy lại. Mặc định 3e-5, nhỏ hơn hẳn
  mức 1e-3 mà vietocr dùng khi huấn luyện từ đầu.

· Kiểm định trên dữ liệu đã thấy là tự lừa mình. Tập kiểm định ở đây gồm 5 văn bản
  ĐỂ RIÊNG HẲN, không một dòng nào của chúng lọt vào huấn luyện (xem chia_tap.py).
  Phần "theo dõi" trong lúc học được cắt từ chính dữ liệu huấn luyện và chỉ dùng để
  nhìn đường cong học; con số DUY NHẤT đáng tin là CER đo bằng do_moc.py.

· Chỉ học ảnh thật sẽ bám quá chặt vào 25 bản quét này — cùng máy quét, cùng vài
  phông chữ, và nội dung văn bản quy phạm lặp lại rất nhiều. Trộn thêm ảnh tổng
  hợp sinh từ corpus hành chính để mở rộng mặt chữ và từ vựng, mặc định một phần
  tổng hợp cho mỗi phần thật.
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
from datetime import datetime, timezone
import hashlib
import json
import pathlib
import random
import shutil
import time

GOC = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(GOC))


# Ký tự kiểu chữ in mà bản gõ từ Word hay dùng, nhưng KHÔNG có trong bộ 229 ký tự
# của vietocr. Gặp một ký tự lạ là bộ mã hoá nhãn ném KeyError và chết cả buổi
# huấn luyện, nên phải nắn về dạng tương đương trước.
#
# Nắn chứ không bỏ dòng: dấu ngoặc kép cong xuất hiện trong hàng nghìn dòng trích
# dẫn điều khoản ("6. Ngân hàng thương mại..."), bỏ hết là mất một phần dữ liệu
# lớn mà chẳng được gì — trên ảnh chúng gần như không khác dấu nháy thẳng.
NAN_KY_TU = str.maketrans({
    "“": '"', "”": '"', "„": '"', "‟": '"',   # “ ” „ ‟
    "‘": "'", "’": "'", "‚": "'", "‛": "'",   # ‘ ’ ‚ ‛
    "–": "-", "—": "-", "―": "-", "−": "-",   # – — ― −
    "…": "...", " ": " ", "­": "", "​": "",   # … nbsp, gạch mềm
    "·": ".", "•": ".", "●": ".", "▪": ".",   # · • ● ▪
    "⁄": "/", "ʼ": "'", "`": "'",
})


def loc_theo_tu_vung(dong: list[str], tu_vung: str) -> tuple[list[str], int]:
    """Nắn ký tự lạ về dạng tương đương, bỏ dòng vẫn còn ký tự ngoài từ vựng."""
    hop_le, bo = [], 0
    trong_bo = set(tu_vung)
    for d in dong:
        ten, _, nhan = d.partition("\t")
        nhan = nhan.translate(NAN_KY_TU)
        if not nhan.strip() or any(c not in trong_bo for c in nhan):
            bo += 1
            continue
        hop_le.append(f"{ten}\t{nhan}")
    return hop_le, bo


def gop_du_lieu(that: pathlib.Path, tong_hop: pathlib.Path | None, ra: pathlib.Path,
                ti_le_tong_hop: float, ti_le_theo_doi: float, hat_giong: int,
                tu_vung: str = "", bo_loc=None) -> tuple[int, int]:
    """Gộp ảnh thật và ảnh tổng hợp vào một thư mục, tách phần theo dõi."""
    tep_that = that / "nhan.tsv"
    if not tep_that.exists():
        sys.exit(f"Không thấy {tep_that}. Chạy gom_dong_that.py rồi chia_tap.py trước.")
    ra.mkdir(parents=True, exist_ok=True)

    dong = []
    for d in tep_that.read_text(encoding="utf-8").splitlines():
        if "\t" not in d:
            continue
        ten, nhan = d.split("\t", 1)
        dich = ra / ten
        if not dich.exists():
            shutil.copy2(that / ten, dich)
        dong.append(f"{ten}\t{nhan}")
    so_that = len(dong)

    so_tong_hop = 0
    if tong_hop and (tong_hop / "nhan.tsv").exists():
        rng = random.Random(hat_giong)
        moi = [d for d in (tong_hop / "nhan.tsv").read_text(encoding="utf-8").splitlines() if "\t" in d]
        rng.shuffle(moi)
        for d in moi[:int(so_that * ti_le_tong_hop)]:
            ten, nhan = d.split("\t", 1)
            # Đổi tên có tiền tố để không đụng tên ảnh thật, và để nhìn tệp là biết
            # mẫu nào tổng hợp mẫu nào thật khi cần soi lại.
            ten_moi = f"th_{ten}"
            dich = ra / ten_moi
            if not dich.exists():
                shutil.copy2(tong_hop / ten, dich)
            dong.append(f"{ten_moi}\t{nhan}")
            so_tong_hop += 1

    dong, bo = loc_theo_tu_vung(dong, tu_vung)
    if bo:
        print(f"Bỏ {bo} dòng còn ký tự ngoài bộ {len(tu_vung)} ký tự của mô hình")
    if bo_loc:
        truoc = len(dong)
        dong = [d for d in dong if not bo_loc.trung(d.partition("\t")[2])]
        print(f"Loại thêm {truoc - len(dong)} nhãn sau chuẩn hóa từ vựng vì trùng tập dành riêng")
    if not dong:
        sys.exit("Không còn dữ liệu huấn luyện hợp lệ; không tự nới bộ lọc")

    random.Random(hat_giong).shuffle(dong)
    moc = int(len(dong) * (1 - ti_le_theo_doi))
    (ra / "nhan_huanluyen.txt").write_text("\n".join(dong[:moc]) + "\n", encoding="utf-8")
    (ra / "nhan_theodoi.txt").write_text("\n".join(dong[moc:]) + "\n", encoding="utf-8")
    print(f"Ảnh thật {so_that} · ảnh tổng hợp {so_tong_hop} · "
          f"học {moc} / theo dõi {len(dong) - moc}")
    return so_that, so_tong_hop


def don_kho_lmdb(ten_bo: str) -> None:
    """Xoá kho lmdb của lần chạy trước, LUÔN LUÔN, trước mỗi lần huấn luyện.

    vietocr đóng gói ảnh vào một kho lmdb đặt ở thư mục ĐANG ĐỨNG (train_<tên>,
    valid_<tên>), và nếu thư mục đó đã tồn tại thì nó DÙNG LẠI chứ không dựng mới.
    Hai kiểu hỏng, kiểu thứ hai nguy hiểm hơn nhiều:

      · Lần trước chết giữa chừng để lại kho dở dang -> lần sau đổ ngay với một câu
        chẳng liên quan gì ("int() argument must be ... not NoneType").
      · Đổi dữ liệu rồi chạy lại -> nó vẫn huấn luyện trên DỮ LIỆU CŨ, không một
        lời cảnh báo, và mọi con số đo được sau đó đều nói về một tập khác.

    Dựng lại kho mất một hai phút, rẻ hơn nhiều so với việc phải ngờ vực con số.
    """
    for thu_muc in (pathlib.Path(f"train_{ten_bo}"), pathlib.Path(f"valid_{ten_bo}")):
        if thu_muc.is_dir():
            shutil.rmtree(thu_muc)
            print(f"Đã xoá kho lmdb cũ {thu_muc}")


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--that", type=pathlib.Path, default=pathlib.Path("training/du_lieu/huan_luyen_that"))
    bo.add_argument("--tong-hop", type=pathlib.Path, default=pathlib.Path("training/du_lieu/huan_luyen"))
    bo.add_argument("--gop", type=pathlib.Path, default=pathlib.Path("training/du_lieu/gop"))
    bo.add_argument("--ra", type=pathlib.Path, default=pathlib.Path("training/ket_qua"))
    bo.add_argument("--mo-hinh", default="vgg_transformer")
    bo.add_argument("--so-buoc", type=int, default=12000)
    bo.add_argument("--lo", type=int, default=24, help="số ảnh mỗi lô; giảm nếu hết bộ nhớ GPU")
    bo.add_argument("--toc-do-hoc", type=float, default=3e-5,
                    help="nhỏ hơn hẳn lúc huấn luyện từ đầu, để không xoá mất thứ đã học")
    bo.add_argument("--ti-le-tong-hop", type=float, default=1.0,
                    help="mỗi ảnh thật thì thêm bao nhiêu ảnh tổng hợp")
    bo.add_argument("--ti-le-theo-doi", type=float, default=0.03)
    bo.add_argument("--hat-giong", type=int, default=20260811)
    bo.add_argument("--luong-doc", type=int, default=0,
                    help="số tiến trình đọc dữ liệu; trên Windows để 0 (xem chú thích)")
    bo.add_argument("--cau-hinh-goc", type=pathlib.Path,
                    help="thư mục base.yml/vgg-transformer.yml của OCR service, không tải cấu hình ngầm")
    bo.add_argument("--trong-so-nen", type=pathlib.Path,
                    help="checkpoint nền cục bộ; dùng để khởi tạo huấn luyện mới")
    bo.add_argument("--ten-bo", help="tên kho LMDB riêng, không tái dùng/xóa kho cũ")
    bo.add_argument("--loai-tru", type=pathlib.Path, action="append", default=[])
    tham_so = bo.parse_args()

    import tuong_thich  # noqa: F401  — phải nạp TRƯỚC vietocr
    from vietocr.tool.config import Cfg, url_config
    from vietocr.model.trainer import Trainer
    import numpy as np
    import torch

    # Cùng seed cho chia dữ liệu, khởi tạo, augmentation và DataLoader của mẻ mới.
    random.seed(tham_so.hat_giong)
    np.random.seed(tham_so.hat_giong)
    torch.manual_seed(tham_so.hat_giong)
    torch.cuda.manual_seed_all(tham_so.hat_giong)
    if tham_so.cau_hinh_goc:
        import yaml
        hop = {}
        for name in ("base.yml", url_config[tham_so.mo_hinh]):
            with (tham_so.cau_hinh_goc / name).open(encoding="utf-8") as f:
                hop.update(yaml.safe_load(f) or {})
        cau_hinh = Cfg(hop)
    else:
        cau_hinh = Cfg.load_config_from_name(tham_so.mo_hinh)
    if tham_so.trong_so_nen:
        if not tham_so.trong_so_nen.is_file() or tham_so.trong_so_nen.stat().st_size < 1000000:
            sys.exit("Thiếu checkpoint nền đầy đủ; không khởi tạo từ LFS pointer")
        cau_hinh["pretrain"] = str(tham_so.trong_so_nen.resolve())
        cau_hinh["weights"] = str(tham_so.trong_so_nen.resolve())
    bo_loc = None
    if tham_so.loai_tru:
        from loai_tru_corpus import BoLocDong, tep_loai_tru
        bo_loc = BoLocDong(tep_loai_tru(tham_so.loai_tru))
    gop_du_lieu(tham_so.that, tham_so.tong_hop, tham_so.gop, tham_so.ti_le_tong_hop,
                tham_so.ti_le_theo_doi, tham_so.hat_giong, cau_hinh["vocab"], bo_loc)
    cau_hinh["device"] = "cuda" if _co_gpu() else "cpu"
    if cau_hinh["device"] == "cpu":
        print("CẢNH BÁO: không thấy GPU. Tinh chỉnh trên CPU mất hàng ngày, gần như"
              " không khả thi — hãy chạy trên máy có GPU.")

    cau_hinh["dataset"] = {
        **cau_hinh["dataset"],
        "name": tham_so.ten_bo or "hanhchinh",
        "data_root": str(tham_so.gop),
        "train_annotation": "nhan_huanluyen.txt",
        "valid_annotation": "nhan_theodoi.txt",
    }
    cau_hinh["trainer"] = {
        **cau_hinh["trainer"],
        "batch_size": tham_so.lo,
        "print_every": 200,
        "valid_every": 2000,
        "iters": tham_so.so_buoc,
        "export": str(tham_so.ra / f"{tham_so.mo_hinh}_hanhchinh.pth"),
        "checkpoint": str(tham_so.ra / "diem_luu.pth"),
        "log": str(tham_so.ra / "nhat_ky.log"),
        "metrics": 2000,
    }
    cau_hinh["optimizer"] = {**cau_hinh.get("optimizer", {}), "max_lr": tham_so.toc_do_hoc}
    # Trên Windows, DataLoader phải dựng tiến trình con bằng "spawn": mỗi tiến trình
    # con nhập lại module chính rồi nhận đối tượng qua pickle. Bộ đọc dữ liệu của
    # vietocr giữ một handle lmdb đang mở, thứ không pickle được, nên tiến trình con
    # chết ngay khi vừa sinh ra và báo về một câu chẳng liên quan gì:
    # "EOFError: Ran out of input". Đọc dữ liệu ngay trong tiến trình chính thì hết
    # chuyện đó; ảnh dòng nhỏ nên khâu đọc không phải nút thắt, GPU vẫn no việc.
    cau_hinh["dataloader"] = {**cau_hinh.get("dataloader", {}), "num_workers": tham_so.luong_doc}

    tham_so.ra.mkdir(parents=True, exist_ok=True)
    (tham_so.ra / "cau_hinh.txt").write_text(repr(cau_hinh), encoding="utf-8")
    if tham_so.ten_bo:
        if not tham_so.ten_bo.replace("_", "").isalnum():
            sys.exit("--ten-bo chỉ dùng chữ, số và dấu gạch dưới")
        for name in (f"train_{tham_so.ten_bo}", f"valid_{tham_so.ten_bo}"):
            if pathlib.Path(name).exists():
                sys.exit(f"Đã có kho {name}; không tự xóa hoặc dùng lại cho mẻ mới")
    else:
        don_kho_lmdb(cau_hinh["dataset"]["name"])

    print(f"\nBắt đầu tinh chỉnh trên {cau_hinh['device']} — {tham_so.so_buoc} bước,"
          f" lô {tham_so.lo}, tốc độ học {tham_so.toc_do_hoc}\n")
    huan_luyen = Trainer(cau_hinh, pretrained=True)
    if tham_so.ten_bo:
        step_goc = huan_luyen.step
        bat_dau = time.monotonic()

        def step_co_ho_so(batch):
            loss = step_goc(batch)
            if huan_luyen.iter % 25 == 0:
                status = {"status": "TRAINING_RUNNING", "iteration": huan_luyen.iter,
                          "total_iterations": tham_so.so_buoc, "last_training_loss": loss,
                          "learning_rate": huan_luyen.optimizer.param_groups[0]["lr"],
                          "elapsed_seconds": time.monotonic() - bat_dau,
                          "updated_at": datetime.now(timezone.utc).isoformat(),
                          "purpose": "Training progress only; not independent-test metrics"}
                (tham_so.ra / "tien_do_huan_luyen.json").write_text(
                    json.dumps(status, ensure_ascii=False, indent=2), encoding="utf-8")
            if huan_luyen.iter % 200 == 0:
                state = {"iteration": huan_luyen.iter, "state_dict": huan_luyen.model.state_dict(),
                         "optimizer": huan_luyen.optimizer.state_dict(),
                         "scheduler": huan_luyen.scheduler.state_dict(),
                         "rng_python": random.getstate(), "rng_numpy": np.random.get_state(),
                         "rng_torch": torch.get_rng_state(), "rng_cuda": torch.cuda.get_rng_state_all(),
                         "config": dict(cau_hinh),
                         "note": "Recovery snapshot; DataLoader position not serialized"}
                tmp = tham_so.ra / "tiep_tuc_sach.dang_ghi"
                torch.save(state, tmp)
                tmp.replace(tham_so.ra / "tiep_tuc_sach.pth")
            return loss

        huan_luyen.step = step_co_ho_so
    huan_luyen.train()

    if tham_so.ten_bo:
        # Export của Trainer có thể chọn theo monitoring. Lưu cả bước cuối để
        # checkpoint 12.000 bước không phụ thuộc quyết định trên tập test mới.
        final = tham_so.ra / f"{tham_so.mo_hinh}_hanhchinh_sach_final.pth"
        torch.save(huan_luyen.model.state_dict(), final)
        (tham_so.ra / "hoan_tat_huan_luyen.json").write_text(json.dumps({
            "status": "TRAINING_COMPLETED", "iters": tham_so.so_buoc,
            "seed": tham_so.hat_giong, "batch_size": tham_so.lo,
            "max_lr": tham_so.toc_do_hoc, "device": cau_hinh["device"],
            "final_weights": str(final), "sha256": hashlib.sha256(final.read_bytes()).hexdigest(),
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "role": "new clean retraining; not recovered historical run 2",
        }, ensure_ascii=False, indent=2), encoding="utf-8")

    ket_qua = tham_so.ra / f"{tham_so.mo_hinh}_hanhchinh.pth"
    print(f"\nXong. Trọng số: {ket_qua}")
    print("Giờ đo lại trên ĐÚNG tập kiểm định đã dùng làm mốc:")
    print(f"  python training/do_moc.py --tap training/du_lieu/kiem_dinh_that --trong-so {ket_qua}")

    # Hỏi dung lượng theo thư mục ĐÃ GIẢI TUYỆT ĐỐI: với đường dẫn tương đối thì
    # .anchor là chuỗi rỗng, và shutil ném FileNotFoundError — chết ở dòng cuối cùng
    # sau khi đã huấn luyện xong, nhìn như cả buổi đổ sông đổ biển (trọng số thì vẫn
    # nằm nguyên trên đĩa).
    if shutil.disk_usage(tham_so.ra.resolve()).free < 2 * 1024 ** 3:
        print("Lưu ý: ổ đĩa còn dưới 2GB.")


def _co_gpu() -> bool:
    try:
        import torch
        return torch.cuda.is_available()
    except Exception:  # noqa: BLE001
        return False


if __name__ == "__main__":
    main()
