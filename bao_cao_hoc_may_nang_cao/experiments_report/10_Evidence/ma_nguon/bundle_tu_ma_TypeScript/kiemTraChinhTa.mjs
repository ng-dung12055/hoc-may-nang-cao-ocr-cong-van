// src/app/services/amTietTiengViet.ts
var DAU_THANH = {
  "\u0301": 1,
  "\u0300": 2,
  "\u0309": 3,
  "\u0303": 4,
  "\u0323": 5
};
var CHU_VIET = /^[a-zđ]+$/;
function tachThanh(amTiet) {
  let thanh = 0;
  let con = "";
  for (const ch of amTiet.normalize("NFD")) {
    const t = DAU_THANH[ch];
    if (t) {
      if (thanh) return null;
      thanh = t;
    } else con += ch;
  }
  return { goc: con.normalize("NFC"), thanh };
}
function boDau(s) {
  return s.toLowerCase().normalize("NFD").replace(/đ/g, "d").replace(/[̀-ͯ]/g, "");
}
function laChuViet(tu) {
  return CHU_VIET.test(boDau(tu));
}
var AM_DAU = [
  "ngh",
  "ng",
  "nh",
  "ch",
  "gh",
  "gi",
  "kh",
  "ph",
  "qu",
  "th",
  "tr",
  "b",
  "c",
  "d",
  "\u0111",
  "g",
  "h",
  "k",
  "l",
  "m",
  "n",
  "p",
  "r",
  "s",
  "t",
  "v",
  "x",
  ""
];
var VAN = /* @__PURE__ */ new Set([
  // a ă â
  "a",
  "ai",
  "ao",
  "au",
  "ay",
  "am",
  "an",
  "ang",
  "anh",
  "ac",
  "ach",
  "ap",
  "at",
  "\u0103m",
  "\u0103n",
  "\u0103ng",
  "\u0103c",
  "\u0103p",
  "\u0103t",
  "\xE2m",
  "\xE2n",
  "\xE2ng",
  "\xE2c",
  "\xE2p",
  "\xE2t",
  "\xE2u",
  "\xE2y",
  // e ê
  "e",
  "eo",
  "em",
  "en",
  "eng",
  "ec",
  "ep",
  "et",
  "\xEA",
  "\xEAu",
  "\xEAm",
  "\xEAn",
  "\xEAnh",
  "\xEAch",
  "\xEAp",
  "\xEAt",
  // i y iê yê
  "i",
  "ia",
  "iu",
  "im",
  "in",
  "inh",
  "ich",
  "ip",
  "it",
  "i\xEAu",
  "i\xEAm",
  "i\xEAn",
  "i\xEAng",
  "i\xEAc",
  "i\xEAp",
  "i\xEAt",
  "y",
  "y\xEAu",
  "y\xEAm",
  "y\xEAn",
  "y\xEAng",
  "y\xEAt",
  // o ô ơ
  "o",
  "oi",
  "om",
  "on",
  "ong",
  "oc",
  "op",
  "ot",
  "oong",
  "ooc",
  "\xF4",
  "\xF4i",
  "\xF4m",
  "\xF4n",
  "\xF4ng",
  "\xF4c",
  "\xF4p",
  "\xF4t",
  "\u01A1",
  "\u01A1i",
  "\u01A1m",
  "\u01A1n",
  "\u01A1p",
  "\u01A1t",
  // u ư uô ươ
  "u",
  "ua",
  "ui",
  "um",
  "un",
  "ung",
  "uc",
  "up",
  "ut",
  "u\xF4i",
  "u\xF4m",
  "u\xF4n",
  "u\xF4ng",
  "u\xF4c",
  "u\xF4t",
  "\u01B0",
  "\u01B0a",
  "\u01B0i",
  "\u01B0u",
  "\u01B0m",
  "\u01B0n",
  "\u01B0ng",
  "\u01B0c",
  "\u01B0t",
  "\u01B0\u01A1i",
  "\u01B0\u01A1u",
  "\u01B0\u01A1m",
  "\u01B0\u01A1n",
  "\u01B0\u01A1ng",
  "\u01B0\u01A1c",
  "\u01B0\u01A1p",
  "\u01B0\u01A1t",
  // âm đệm o
  "oa",
  "oai",
  "oao",
  "oay",
  "oam",
  "oan",
  "oang",
  "oanh",
  "oac",
  "oach",
  "oap",
  "oat",
  "o\u0103m",
  "o\u0103n",
  "o\u0103ng",
  "o\u0103c",
  "o\u0103t",
  "oe",
  "oeo",
  "oen",
  "oet",
  // âm đệm u
  "u\xE2n",
  "u\xE2ng",
  "u\xE2t",
  "u\xE2y",
  "u\xEA",
  "u\xEAch",
  "u\xEAnh",
  "u\u01A1",
  "uy",
  "uya",
  "uyu",
  "uyn",
  "uynh",
  "uych",
  "uyp",
  "uyt",
  "uy\xEAn",
  "uy\xEAt"
]);
var TRUOC_E_I = /^[eêiy]/;
function hopLuatGhep(dau, van) {
  const eI = TRUOC_E_I.test(van);
  switch (dau) {
    case "c":
      return !eI;
    case "k":
      return eI;
    case "g":
      return !/^[eê]/.test(van);
    // "gì", "gìn" vẫn đúng
    case "gh":
    case "ngh":
      return /^[eêi]/.test(van);
    case "ng":
      return !/^[eêi]/.test(van);
    case "gi":
      return !/^i/.test(van);
    case "qu":
      return van !== "" && !/^[uoư]/.test(van);
    default:
      return true;
  }
}
function kiemAmTiet(tu) {
  const thap = tu.toLowerCase().normalize("NFC");
  if (!laChuViet(thap)) return { hopLe: false, lyDo: "C\xF3 k\xFD t\u1EF1 kh\xF4ng thu\u1ED9c b\u1EA3ng ch\u1EEF c\xE1i ti\u1EBFng Vi\u1EC7t" };
  const t = tachThanh(thap);
  if (!t) return { hopLe: false, lyDo: "M\u1ED9t ch\u1EEF mang hai d\u1EA5u thanh" };
  if (/[fjwz]/.test(t.goc)) return { hopLe: false, lyDo: "C\xF3 ch\u1EEF f/j/w/z \u2014 kh\xF4ng c\xF3 trong \xE2m ti\u1EBFt ti\u1EBFng Vi\u1EC7t" };
  let coVan = false;
  for (const dau of AM_DAU) {
    if (!t.goc.startsWith(dau)) continue;
    const van = t.goc.slice(dau.length);
    if (!VAN.has(van)) continue;
    coVan = true;
    if (/^y[êe]/.test(van) && dau !== "" && dau !== "qu") continue;
    if (!hopLuatGhep(dau, van)) continue;
    if (/(c|ch|p|t)$/.test(van) && t.thanh !== 1 && t.thanh !== 5) {
      return { hopLe: false, lyDo: `V\u1EA7n "-${van}" ch\u1EC9 mang d\u1EA5u s\u1EAFc ho\u1EB7c n\u1EB7ng` };
    }
    return { hopLe: true };
  }
  return {
    hopLe: false,
    lyDo: coVan ? "Sai lu\u1EADt gh\xE9p \xE2m \u0111\u1EA7u v\u1EDBi v\u1EA7n (c/k, g/gh, ng/ngh)" : "Kh\xF4ng gh\xE9p th\xE0nh \xE2m ti\u1EBFt ti\u1EBFng Vi\u1EC7t"
  };
}

// src/app/services/kiemTraChinhTa.ts
var MAU_TU = /[\p{L}\p{M}]+/gu;
var KY_HIEU_RAC = /[|¦~^`¬{}\\©®¢£¥«»•¤�]/gu;
var SO_GIUA_CHU = /\p{Ll}[\p{M}]*\d+\p{Ll}/u;
var CHU_GIUA_SO = /\d[OolI|]\d|\d[OolI]$/;
var SO_GIONG_CHU = { "0": "o", "1": "l", "5": "s", "6": "b", "8": "b" };
function giuHoaThuong(mau, tu) {
  if (mau.length > 1 && mau === mau.toUpperCase()) return tu.toUpperCase();
  if (mau[0] && mau[0] !== mau[0].toLowerCase()) return tu[0].toUpperCase() + tu.slice(1);
  return tu;
}
function cumQuanh(text, dau, cuoi) {
  let tu = dau, den = cuoi;
  while (tu > 0 && !/\s/.test(text[tu - 1])) tu--;
  while (den < text.length && !/\s/.test(text[den])) den++;
  return { tu, den, chu: text.slice(tu, den) };
}
function laVietTat(chu) {
  const hoa = [...chu].filter((c) => c !== c.toLowerCase()).length;
  return hoa >= 2 && !/[̀-ͯ]/.test(chu.normalize("NFD"));
}
function laVietHoaDau(chu) {
  return chu[0] !== chu[0].toLowerCase() && chu.slice(1) === chu.slice(1).toLowerCase();
}
function laDauCau(text, dau) {
  const truoc = text.slice(Math.max(0, dau - 40), dau).replace(/[ \t"“(\-–]+$/u, "");
  return truoc === "" || /[.!?:;\n]$/.test(truoc);
}
function coDauTiengViet(chu) {
  return /đ/i.test(chu) || /[̀-ͯ]/.test(chu.normalize("NFD"));
}
function kiemTraVanBan(text, mh, tuyChon = {}) {
  const nguCanh = tuyChon.nguCanh ?? true;
  const boQua = tuyChon.boQua ?? /* @__PURE__ */ new Set();
  const loi = [];
  const daBao = /* @__PURE__ */ new Set();
  for (const m of text.matchAll(KY_HIEU_RAC)) {
    const i = m.index ?? 0;
    loi.push({
      batDau: i,
      ketThuc: i + m[0].length,
      tu: m[0],
      loai: "ky_tu_la",
      mucDo: "loi",
      lyDo: "K\xFD hi\u1EC7u l\u1EA1 \u2014 th\u01B0\u1EDDng do v\u1EBFt b\u1EA9n ho\u1EB7c \u0111\u01B0\u1EDDng k\u1EBB b\u1ECB \u0111\u1ECDc th\xE0nh ch\u1EEF",
      goiY: []
    });
  }
  const ds = [];
  let cuoiTruoc = -1;
  for (const m of text.matchAll(MAU_TU)) {
    const dau = m.index ?? 0;
    const chu = m[0];
    ds.push({
      dau,
      cuoi: dau + chu.length,
      chu,
      chiSo: mh.tra(chu),
      lienTruoc: cuoiTruoc >= 0 && /^\s+$/.test(text.slice(cuoiTruoc, dau))
    });
    cuoiTruoc = dau + chu.length;
  }
  for (const m of text.matchAll(/\S+/g)) {
    const cum = m[0];
    const dau = m.index ?? 0;
    if (!/\d/.test(cum) || cum.includes("/")) continue;
    const loiSo = SO_GIUA_CHU.test(cum) ? "chu" : CHU_GIUA_SO.test(cum) ? "so" : null;
    if (!loiSo) continue;
    const goi = loiSo === "chu" ? cum.replace(/\d/g, (d) => SO_GIONG_CHU[d] ?? d).replace(/[^\p{L}\p{M}]+$/u, "") : cum.replace(/[OoIl|]/g, (c) => c === "O" || c === "o" ? "0" : "1");
    daBao.add(dau);
    loi.push({
      batDau: dau,
      ketThuc: dau + cum.length,
      tu: cum,
      loai: "ky_tu_la",
      mucDo: "loi",
      lyDo: loiSo === "chu" ? "Ch\u1EEF s\u1ED1 l\u1EABn gi\u1EEFa ch\u1EEF c\xE1i \u2014 OCR nh\u1EA7m o\u21940, l\u21941" : "Ch\u1EEF c\xE1i l\u1EABn trong d\xE3y s\u1ED1 \u2014 OCR nh\u1EA7m 0\u2194O, 1\u2194l",
      goiY: goi !== cum ? [goi] : []
    });
  }
  ds.forEach((t, k) => {
    const truoc = t.lienTruoc && k > 0 ? ds[k - 1].chiSo : -1;
    const sau = k + 1 < ds.length && ds[k + 1].lienTruoc ? ds[k + 1].chiSo : -1;
    const thap = t.chu.toLowerCase();
    if ([...t.chu].length < 2 || boQua.has(thap)) return;
    const cum = cumQuanh(text, t.dau, t.cuoi);
    if (daBao.has(cum.tu)) return;
    if (/[\d/@_]/.test(cum.chu) || /\p{L}\.\p{L}/u.test(cum.chu)) return;
    const ghiLoi = (loai, mucDo, lyDo, goiY) => loi.push({
      batDau: t.dau,
      ketThuc: t.cuoi,
      tu: t.chu,
      loai,
      mucDo,
      lyDo,
      goiY: goiY.map((g) => giuHoaThuong(t.chu, g))
    });
    const goiYTu = (ung2) => [...new Set(ung2.slice(0, 3).map((u) => mh.beMatCua(u.chiSo)))];
    const tenRieng = laVietHoaDau(t.chu) && !laDauCau(text, t.dau);
    if (t.chiSo >= 0) {
      if (!nguCanh || tenRieng || truoc < 0 && sau < 0) return;
      if (!kiemAmTiet(t.chu).hopLe) return;
      const ung2 = mh.xepHang(mh.ungVienGan(t.chu, 1.5), truoc, sau).filter((u) => truoc >= 0 && mh.demBigram(truoc, u.chiSo) > 0 || sau >= 0 && mh.demBigram(u.chiSo, sau) > 0);
      if (!ung2.length) return;
      const chenh = ung2[0].diem - mh.diemNguCanh(t.chiSo, truoc, sau);
      if (chenh > mh.ts.theta) {
        ghiLoi("ngu_canh", "nghi", `Ng\u1EEF c\u1EA3nh h\u1EE3p v\u1EDBi "${mh.beMatCua(ung2[0].chiSo)}" h\u01A1n`, goiYTu(ung2));
      }
      return;
    }
    if (!laChuViet(t.chu)) {
      ghiLoi("ky_tu_la", "loi", "C\xF3 k\xFD t\u1EF1 kh\xF4ng thu\u1ED9c b\u1EA3ng ch\u1EEF c\xE1i ti\u1EBFng Vi\u1EC7t", []);
      return;
    }
    const am = kiemAmTiet(t.chu);
    const ungXa = () => mh.xepHang(mh.ungVienXa(t.chu, 2), truoc, sau);
    if (!am.hopLe) {
      if (laVietTat(t.chu)) return;
      const coTheTenRieng = !coDauTiengViet(t.chu) && t.chu[0] !== t.chu[0].toLowerCase();
      ghiLoi("sai_am_tiet", coTheTenRieng ? "nghi" : "loi", am.lyDo ?? "Kh\xF4ng ph\u1EA3i \xE2m ti\u1EBFt ti\u1EBFng Vi\u1EC7t", goiYTu(ungXa()));
      return;
    }
    const ung = ungXa();
    const gan = !tenRieng && ung.length > 0 && ung[0].chiPhi <= 1;
    ghiLoi(
      "ngoai_tu_dien",
      gan ? "loi" : "nghi",
      gan ? "Kh\xF4ng c\xF3 trong t\u1EEB \u0111i\u1EC3n, g\u1EA7n v\u1EDBi m\u1ED9t t\u1EEB quen" : "Kh\xF4ng c\xF3 trong t\u1EEB \u0111i\u1EC3n \u2014 c\xF3 th\u1EC3 l\xE0 t\xEAn ri\xEAng ho\u1EB7c t\u1EEB hi\u1EBFm",
      goiYTu(ung)
    );
  });
  return loi.sort((a, b) => a.batDau - b.batDau);
}
function apDungSua(text, l, chuMoi) {
  return text.slice(0, l.batDau) + chuMoi + text.slice(l.ketThuc);
}
export {
  apDungSua,
  kiemTraVanBan
};
