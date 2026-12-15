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
function khoaAmTiet(amTiet) {
  const t = tachThanh(amTiet.toLowerCase());
  return t ? `${t.goc}${t.thanh}` : null;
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
export {
  boDau,
  khoaAmTiet,
  kiemAmTiet,
  laChuViet,
  tachThanh
};
