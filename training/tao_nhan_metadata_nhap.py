"""Xuất nhãn metadata nháp từ phần đầu/khối ký đã soát; không xem dự đoán extractor."""

import argparse
import csv
import hashlib
import json
from pathlib import Path


# Đây là phiên âm thủ công từ tài liệu nguồn, không phải kết quả trích xuất.
# Trường không có tiêu đề/type rõ ràng để trống và giải thích trong ghi chú.
NHAN = [
    ("01-2025-QD-UBND-SHA", "01/QĐ-UBND", "01/07/2025",
     "ỦY BAN NHÂN DÂN XÃ SƠN HẠ", "Về việc thành lập Trung tâm Cung ứng Dịch vụ công xã Sơn Hạ",
     "Quyết định", "Võ Thị Xuân Liễu", ""),
    ("01-2025-KH-HDNVQS-NN", "01 /KH-HĐNVQS", "15/08/2025",
     "UBND XÃ NGUYỄN NGHIÊM HỘI ĐỒNG NGHĨA VỤ QUÂN SỰ",
     "Tổ chức xét duyệt Nghĩa vụ quân sự cấp xã năm 2026", "Kế hoạch", "Nguyễn Trung Trực", ""),
    ("07-2013-TT-BNNPTNT", "07 /2013/TT-BNNPTNT", "22/01/2013",
     "BỘ NÔNG NGHIỆP VÀ PHÁT TRIỂN NÔNG THÔN",
     "Ban hành Quy chuẩn kỹ thuật quốc gia đối với rau, quả, chè búp tươi đủ điều kiện bảo đảm an toàn thực phẩm trong quá trình sản xuất, sơ chế",
     "Thông tư", "Bùi Bá Bổng", "Ngày ban hành ở đầu văn bản; không dùng ngày trong dấu ĐẾN."),
    ("09-2024-CT-HU-TVT", "09-CT/HU", "16/02/2024",
     "ĐẢNG BỘ TỈNH CÀ MAU HUYỆN UỶ TRẦN VĂN THỜI",
     "về việc tăng cường các biện pháp ứng phó, khắc phục hậu quả do hạn hán trên địa bàn huyện",
     "Chỉ thị", "Nguyễn Minh Nhứt", "Giữ cách viết UỶ trên nguồn."),
    ("20-2026-TTR-BCH-PG", "20/TTr-BCH", "06/03/2026",
     "UBND XÃ PHƯỚC GIANG BAN CHỈ HUY QUÂN SỰ",
     "Về việc Thành lập Ban Tuyển sinh quân sự cấp xã và tổ chức sơ tuyển vào đào tạo đại học, cao đẳng quân sự năm 2026",
     "Tờ trình", "Võ Duy Thành", "Bỏ cấp bậc Trung uý khỏi trường họ tên."),
    ("30-2026-KH-BCD-PCCC-QNG", "30 /KH-BCĐ", "02/03/2026",
     "UBND TỈNH QUẢNG NGÃI BAN CHỈ ĐẠO PCCC TỈNH",
     "Triển khai công tác phòng cháy, chữa cháy và cứu nạn, cứu hộ trên địa bàn tỉnh năm 2026",
     "Kế hoạch", "Đỗ Tâm Hiển", "Không lấy cơ quan/ngày của dấu nhận làm cơ quan/ngày ban hành."),
    ("33-2025-TTR-THNN", "33/TTr-THNN", "02/10/2025",
     "UBND PHƯỜNG ĐỨC PHỔ TRƯỜNG TIỂU HỌC NGUYỄN NGHIÊM",
     "xin tổ chức cho học sinh tham gia tiết học thực tế nội dung giáo dục địa phương khối lớp 3 tại Phù điêu chiếm huyện đường Đức Phổ, Nhà lưu niệm Nguyễn Nghiêm, năm học 2025-2026",
     "Tờ trình", "Nguyễn Ngọc Tuấn", "Bỏ tiền tố V/v; không dùng cơ quan trong dấu ĐẾN."),
    ("36-2025-CV-VHXH-NN", "36 /VHXH", "21/08/2025",
     "UBND XÃ NGUYỄN NGHIÊM PHÒNG VĂN HOÁ - XÃ HỘI",
     "đề nghị giao nhiệm vụ ký hợp đồng chi trả trợ cấp xã hội hàng tháng cho đối tượng bảo trợ xã hội qua Bưu điện trên địa bàn Xã Nguyễn Nghiêm",
     "", "Trần Văn Hùng", "Bản nguồn không có dòng ghi rõ loại Công văn; theo quy ước không suy ra loại."),
    ("52-2025-TTR-VHXH-PG", "52/TTr-VHXH", "08/08/2025",
     "UBND XÃ PHƯỚC GIANG PHÒNG VĂN HÓA - XÃ HỘI",
     "Về việc đề nghị thành lập Hội đồng xác nhận Người có công", "Tờ trình", "Phan Thị Ánh Lệ", ""),
    ("CDC-HN-2025-07-02", "", "02/07/2025",
     "SỞ Y TẾ HÀ NỘI TRUNG TÂM KIỂM SOÁT BỆNH TẬT", "", "Thư mời báo giá", "Bùi Văn Hào",
     "Không thấy số ký hiệu hoặc trích yếu riêng ở đầu trang; không tự viết trích yếu từ thân bài."),
    ("CDC-HN-2025-11-10", "", "03/11/2025",
     "SỞ Y TẾ HÀ NỘI TRUNG TÂM KIỂM SOÁT BỆNH TẬT",
     "Thuê đơn vị thẩm định giá cho tài sản thanh lý", "Thư mời báo giá", "Bùi Văn Hào",
     "Không thấy số ký hiệu; ngày ban hành là 03/11/2025, mã thư mục gắn ngày hạn nhận 10/11/2025."),
]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--ban-nhan", type=Path, required=True)
    p.add_argument("--ra", type=Path, default=Path("data/metadata_nhan"))
    a = p.parse_args()
    source_hashes = {}
    for row in NHAN:
        source = a.ban_nhan / row[0] / "ban_chuan.txt"
        if not source.is_file():
            raise ValueError(f"Thiếu bản chữ đã soát: {source}")
        source_hashes[row[0]] = hashlib.sha256(source.read_bytes()).hexdigest()
    a.ra.mkdir(parents=True, exist_ok=True)
    f = a.ra / "nhan_truong_AI_CHUA_XAC_NHAN.csv"
    with f.open("w", encoding="utf-8-sig", newline="") as out:
        w = csv.writer(out)
        w.writerow(["ma_van_ban", "so_ky_hieu", "ngay_ban_hanh", "co_quan_ban_hanh",
                    "trich_yeu", "loai_van_ban", "nguoi_ky", "ghi_chu"])
        for row in NHAN:
            w.writerow([*row[:-1], "NHÁP AI, CHƯA XÁC NHẬN METADATA. " + row[-1]])
    (a.ra / "nguon_nhan_metadata_nhap.json").write_text(json.dumps({
        "status": "AI_DRAFT_NOT_FIELD_GOLD", "annotator": "AI",
        "human_field_reviewed": False, "n": len(NHAN),
        "labels_sha256": hashlib.sha256(f.read_bytes()).hexdigest(),
        "source_text_sha256": source_hashes,
        "method": "Phiên âm phần đầu/khối ký của bản soát; không chạy extractor để tạo nhãn.",
        "notes": "Nhãn chữ toàn trang đã được người dùng soát không thay thế xác nhận "
                 "quy ước từng trường. Chưa có phân nhóm mức suy giảm/cách thu nhận đã chốt. "
                 "Không thay nhan_truong.csv, không dùng nháp này để báo chỉ số.",
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Prepared {len(NHAN)} AI draft records, not benchmark gold: {f}")


if __name__ == "__main__":
    main()
