// Köməkçi funksiyalar, e-taxes sorğuları və qaimənin çevrilməsi (Python proqramının eyni məntiqi).
const ETAX = "https://new.e-taxes.gov.az";
const REYESTR_URL = ETAX + "/api/po/authless/public/v1/authless/findTaxpayer";
const AYAR_DEF = {
  sheher: "Bakı şəhəri",
  giris_sablon: "Biz, aşağıda imza edənlər, Satıcı {satici} (VÖEN {satici_voen}) və Alıcı {alici} (VÖEN {alici_voen}), bu aktı tərtib etdik ona görə ki, {esas}aşağıda göstərilən mallar Satıcı tərəfindən təhvil verilmiş, Alıcı tərəfindən qəbul edilmişdir.",
  iddia_cumlesi: "Akt iki nüsxədə tərtib edilmişdir, hər tərəfdə bir nüsxə saxlanılır.",
  protokol_yarat: true,
  protokol_basliq: "QİYMƏT RAZILAŞDIRMA PROTOKOLU",
  protokol_giris_sablon: "Biz, aşağıda imza edənlər, Satıcı {satici} (VÖEN {satici_voen}) və Alıcı {alici} (VÖEN {alici_voen}), bu protokolu ona dair tərtib etdik ki, {esas}tərəflər aşağıda göstərilən malların (işlərin, xidmətlərin) qiymətləri barədə razılığa gəlmişlər.",
  hesab_basliq: "HESAB-FAKTURA",
  hesab_giris_sablon: "Satıcı {satici} (VÖEN {satici_voen}) tərəfindən {esas}aşağıda göstərilən mallar üzrə hesab-faktura təqdim edilir. Ödənişin aşağıda göstərilən bank rekvizitlərinə köçürülməsi xahiş olunur.",
  direktor_duzelis: {},
  sedr_voen: ["1500046831"],  // bu VÖEN-lər üçün qiymət razılaşdırma protokolunda «Direktor» əvəzinə «Sədr» yazılır
  esas_evezlemeleri: [["müqaviləsi\\s*$", "müqaviləsinə"]],
  tip_adlari: {},
};
let AYAR = { ...AYAR_DEF };
let LOG = (m) => {};
let DAYANDI = () => false;

const STATUS_AZ = {
  approved: "Təsdiqləndi", onApproval: "Təsdiq gözləyir", approvedBySystem: "Sistem tərəfindən təsdiqlənib",
  updateApproval: "Dəyişiklik təsdiqi gözləyir", updateRequested: "Dəyişiklik tələb olunub",
  cancelRequested: "Ləğv tələb olunub", onApprovalEdited: "Düzəliş təsdiq gözləyir", deactivated: "Ləğv edilib",
  cancelationRefused: "Ləğvetmə rədd edilib", deleted: "Silindi", deletedBySystem: "Sistem tərəfindən silindi",
  cancelled: "Ləğv edilib", canceled: "Ləğv edilib", passive: "Passiv", correctionRefused: "Düzəliş rədd edilib",
};
// tanış olmayan statusu söz parçasına görə tapır (cancel -> Ləğv edilib, delet -> Silindi, passiv/inactive -> Passiv)
function statusAz(k) {
  if (!k) return "";
  if (STATUS_AZ[k]) return STATUS_AZ[k];
  const a = String(k).toLowerCase();
  if (a.includes("cancel") && !a.includes("request")) return "Ləğv edilib";
  if (a.includes("delet")) return a.includes("system") ? "Sistem tərəfindən silindi" : "Silindi";
  if (a.includes("passiv") || a.includes("inactive")) return "Passiv";
  return String(k);
}
const NOV_AZ = { current: "Cari", corrected: "Düzəliş edilmiş" };
const TIP_AZ = {
  MT: "Malların, işlərin və xidmətlərin təqdim edilməsi barədə elektron qaimə-faktura",
  MQ: "Malların qaytarılması barədə elektron qaimə-faktura",
};

// ------------------------------------------------------------------ köməkçilər
function azLower(s) { return s.replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase(); }
function azAdlandir(ad) {
  return ad.trim().split(/\s+/).filter(Boolean).map((w) => {
    const k = azLower(w);
    if (["oğlu", "qızı", "oglu", "qizi", "ogly"].includes(k)) return k;
    return (k[0] === "i" ? "İ" : k[0].toLocaleUpperCase("az")) + k.slice(1);
  }).join(" ");
}
function fmt(x) {
  const neg = x < 0;
  let [i, d] = Math.abs(x).toFixed(2).split(".");
  i = i.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (neg ? "-" : "") + i + "," + d;
}
function fmtQiymet(x) {
  const t = Math.abs(x).toFixed(9).replace(/0+$/, "");
  const dec = t.includes(".") ? t.split(".")[1] : "";
  if (dec.length <= 2) return fmt(x);
  return (x < 0 ? "-" : "") + String(Math.floor(Math.abs(x))).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + dec;
}
function num(s) {
  const t = String(s == null ? "" : s).trim().replace(/\s/g, "");
  const v = t ? parseFloat(t) : 0;
  return isNaN(v) ? 0 : v;
}
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const TEKLER = ["", "bir", "iki", "üç", "dörd", "beş", "altı", "yeddi", "səkkiz", "doqquz"];
const ONLAR = ["", "on", "iyirmi", "otuz", "qırx", "əlli", "altmış", "yetmiş", "səksən", "doxsan"];
function ucReqemli(n) {
  const s = [], y = Math.floor(n / 100), o = Math.floor(n / 10) % 10, t = n % 10;
  if (y) s.push((y === 1 ? "" : TEKLER[y] + " ") + "yüz");
  if (o) s.push(ONLAR[o]);
  if (t) s.push(TEKLER[t]);
  return s.join(" ");
}
function yaziIle(n) {
  if (n === 0) return "sıfır";
  const p = [];
  for (const [bol, ad] of [[1e9, "milyard"], [1e6, "milyon"], [1000, "min"]]) {
    const q = Math.floor(n / bol);
    if (q) { p.push(ad === "min" && q === 1 ? "min" : ucReqemli(q) + " " + ad); n %= bol; }
  }
  if (n) p.push(ucReqemli(n));
  return p.join(" ");
}
function meblegYazi(yekun) {
  yekun = r2(yekun);
  const m = Math.floor(yekun), q = Math.round((yekun - m) * 100);
  const s = `${yaziIle(m)} manat ${String(q).padStart(2, "0")} qəpik`;
  return (s[0] === "i" ? "İ" : s[0].toUpperCase()) + s.slice(1);
}
function tarixCevir(s) {
  s = String(s || "");
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  m = s.match(/^(\d{2})[-./](\d{2})[-./](\d{4})/);
  if (m) return `${m[1]}.${m[2]}.${m[3]}`;
  return s;
}
function tarixSaat(s) {
  s = String(s || "");
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}T/.test(s) && /(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const d = new Date(s);
    if (!isNaN(d)) {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baku", day: "2-digit", month: "2-digit",
        year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
      return `${p.day}.${p.month}.${p.year} ${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
    }
  }
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (m) return `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}`;
  return tarixCevir(s);
}
function iso(s) { // dd.mm.yyyy -> yyyy-mm-dd
  const m = String(s || "").match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
function tarixTap(x) {
  for (const k of ["creationDate", "createdAt", "invoiceDate", "date", "creationTime", "created", "createDate", "modifiedAt"]) {
    const v = x[k];
    if (!v) continue;
    const s = String(v);
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{2})[.\-](\d{2})[.\-](\d{4})/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  }
  return null;
}
const araliqda = (t, dan, ya) => dan <= t && t <= ya;  // ISO sətirləri
const ddmmyyyy = (isoS) => isoS.split("-").reverse().join("-");
const gozle = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ reyestr (direktor)
let _reyKesh = null, _reyYaz = Promise.resolve();
const _reyGozleyen = {};  // eyni VÖEN eyni anda bir dəfə sorğulanır
async function reyestr(voen) {
  if (!_reyKesh) _reyKesh = (await KOPRU("get", { key: "direktorlar" })) || {};
  if (_reyKesh[voen]) return _reyKesh[voen];
  if (_reyGozleyen[voen]) return _reyGozleyen[voen];
  return (_reyGozleyen[voen] = (async () => {
    const r = await KOPRU("fetch", { url: REYESTR_URL, metod: "POST",
      json: { tin: voen, type: "legalEntity", serviceCode: "checkLegalName", isStateRegistry: true } });
    try {
      const t = JSON.parse(r.text).taxpayers[0];
      const n = { ad: t.name, direktor: azAdlandir(t.legalTaxpayerStatus.legitimate) };
      _reyKesh[voen] = n;
      _reyYaz = _reyYaz.then(() => KOPRU("set", { key: "direktorlar", value: _reyKesh }));  // yazmalar növbə ilə
      return n;
    } catch (e) { LOG(`  ! Reyestr sorğusu alınmadı (${voen})`); return null; }
    finally { delete _reyGozleyen[voen]; }
  })());
}
const _SOYAD = ["yeva", "yev", "ova", "eva", "ov", "ev", "zadə", "zade", "ski", "skaya"];
const _SOYAD_UZUN = ["lı", "li", "lu", "lü"];  // yalnız uzun sözlərdə (Əli, Vəli kimi adlarla qarışmasın)
const _ATA = ["oğlu", "qızı", "oglu", "qizi", "ogly", "kızı"];
function _soyaddir(t) { const k = azLower(t); return _SOYAD.some((x) => k.endsWith(x)) || (k.length >= 6 && _SOYAD_UZUN.some((x) => k.endsWith(x))); }
// Fərdi sahibkarın adı: Soyad Ad Ata adı sırası ilə
function soyadAdAta(ad) {
  const tok = ad.trim().replace(/^"|"$/g, "").split(/\s+/).filter(Boolean);
  const i = tok.findIndex((t, k) => k >= 1 && _ATA.includes(azLower(t)));
  if (i < 0) return azAdlandir(tok.join(" "));
  const ata = tok.slice(i - 1, i + 1);
  let qalan = [...tok.slice(0, i - 1), ...tok.slice(i + 1)];
  if (qalan.length === 2 && !_soyaddir(qalan[0]) && _soyaddir(qalan[1])) qalan = [qalan[1], qalan[0]];
  return azAdlandir([...qalan, ...ata].join(" "));
}
// Fərdi sahibkar / fiziki şəxs: VÖEN ilə ad (e-taxes «Vergi ödəyiciləri barədə məlumat» xidməti, giriş tələb etmir). Tapılmasa null.
const _fizKesh = {};
async function fizikiAd(voen) {
  voen = String(voen || "").trim();
  if (!/^\d{10}$/.test(voen)) return null;
  if (voen in _fizKesh) return _fizKesh[voen];
  let n = null;
  try {
    const r = await KOPRU("fetch", { url: REYESTR_URL, metod: "POST", json: { tin: voen, type: "naturalPerson", serviceCode: "findTaxpayerByTinAndName" } });
    const t = (JSON.parse(r.text).taxpayers || [])[0];
    if (t && t.name) n = { ad: azAdlandir(String(t.name)) };
  } catch (e) { LOG(`  ! Fiziki şəxs sorğusu alınmadı (${voen})`); }
  return (_fizKesh[voen] = n);
}
async function teref(voen, adQaime) {
  if (String(voen).endsWith("2")) {
    // VÖEN sonu 2 = fərdi sahibkar: reyestrə sorğu yoxdur
    const sexs = soyadAdAta(adQaime || String(voen));
    return { voen, ad: sexs, rol: "Fərdi Sahibkar", direktor: (AYAR.direktor_duzelis || {})[voen] || sexs };
  }
  const r = await reyestr(voen);
  const ad = (r && r.ad) || adQaime || voen;
  const full = ad.startsWith('"') || ad.includes("Cəmiyyət") ? ad : `"${ad}"`;
  const kicik = azLower(ad.replace(/^"|"$/g, "").trim());
  const rol = /(oğlu|qızı)$/.test(kicik) ? "Fərdi Sahibkar" : "Direktor";
  let direktor = (AYAR.direktor_duzelis || {})[voen] || (r && r.direktor) || "";
  if (!direktor && rol === "Fərdi Sahibkar") direktor = soyadAdAta(ad);
  return { voen, ad: formaDuzelt(full), rol, direktor };
}
// Dırnaqdan sonrakı təşkilati-hüquqi forma eyni yazılsın: MƏHDUD MƏSULİYYƏTLİ CƏMİYYƏTİ -> Məhdud Məsuliyyətli Cəmiyyəti
function formaDuzelt(ad) {
  const i = ad.lastIndexOf('"');
  if (i <= 0 || i === ad.length - 1) return ad;
  const basHerf = (w) => { const k = azLower(w); return (k[0] === "i" ? "İ" : k[0] === "ı" ? "I" : k[0].toUpperCase()) + k.slice(1); };
  return ad.slice(0, i + 1) + ad.slice(i + 1).replace(/[^\s]+/g, (w) => (/^[^\d]+$/.test(w) ? basHerf(w) : w));
}
const DUZELISLER = new Set();  // avtomatik yazı düzəlişləri (nəticədə göstərilir)
function esasCumle(q) {
  let es = (q.esas || "").trim();
  if (!es) return "";
  const _ilk = es.replace(/\s*əsasən\s*$/, "").replace(/[\s.,;:]+$/, "");
  for (const [desen, evez] of AYAR.esas_evezlemeleri || []) es = es.replace(new RegExp(desen), evez);
  es = es.replace(/\s*əsasən\s*$/, "").replace(/[\s.,;:]+$/, "");
  es = es.replace(/(\d{4})\s*-?\s*(?:c[iıuü])\s+il\b/g, (a, il) => `${il}-${_ilSonluq(il)} il`);  // 2024 ci il -> 2024-cü il
  es = es.replace(/([A-Za-zƏəÖöÜüĞğŞşÇçİıI]+)$/, (a) => _yonluk(a));  // müqavilə -> müqaviləyə
  if (es !== _ilk) DUZELISLER.add(`${(q.seriya || "") + (q.nomre || "")}: «${_ilk}» → «${es}»`);
  return es + (/(üzrə|görə|əsasında|uyğun olaraq)$/i.test(es) ? " " : " əsasən ");
}
// İlin sıra sonluğu: 2024 -> cü, 2026 -> cı
function _ilSonluq(il) {
  const n = +il, s = n % 10, o = Math.floor(n / 10) % 10;
  if (s) return ["", "ci", "ci", "cü", "cü", "ci", "cı", "ci", "ci", "cu"][s];
  if (o) return ["", "cu", "ci", "cu", "cı", "ci", "cı", "ci", "ci", "cı"][o];
  return n % 1000 === 0 ? "ci" : "cü";
}
// «əsasən» sözündən əvvəlki söz yönlük halda olmalıdır (yalnız tanınan sənəd sözləri)
const _YONLUK_SOZ = ["müqavilə", "akt", "razılaşma", "sifariş", "hesab", "protokol", "əlavə", "faktura", "hesab-faktura", "qaimə", "invoys",
  "saziş", "məktub", "ərizə", "tələbnamə", "smeta", "əmr", "sərəncam", "qərar", "kontrakt", "spesifikasiya", "tapşırıq", "müraciət"];
function _yonluk(soz) {
  const k = azLower(soz);
  if (!_YONLUK_SOZ.includes(k)) return soz;
  const sait = [...k].filter((c) => "aıoueəiöü".includes(c)).pop(), qalin = "aıou".includes(sait);
  const ek = ("aıoueəiöü".includes(k.slice(-1)) ? "y" : "") + (qalin ? "a" : "ə");
  return soz + (soz === soz.toUpperCase() && soz.length > 1 ? ek.toUpperCase() : ek);
}
const _tip = (t) => (t === true ? "protokol" : t || "tta");  // köhnə boolean çağırışlarla uyğunluq
function aktBasliq(t) { t = _tip(t); return t === "protokol" ? AYAR.protokol_basliq : t === "hesab" ? AYAR.hesab_basliq : XIDMET ? "GÖRÜLMÜŞ İŞLƏRİN, XİDMƏTLƏRİN TƏHVİL-TƏSLİM AKTI" : "TƏHVİL-TƏSLİM AKTI"; }
// Son cümlə: protokolda «Akt» sözü «Protokol» olur, hesab-fakturada yazılmır
function iddiaMetni(tip) { tip = _tip(tip); const t = AYAR.iddia_cumlesi || ""; return tip === "hesab" ? "" : tip === "protokol" ? t.replace(/^Akt\b/, "Qiymət razılaşdırma protokolu") : t; }
function girisMetni(q, sat, alc, tip) {
  tip = _tip(tip);
  let sablon = AYAR.giris_sablon;
  if (tip === "protokol") sablon = AYAR.protokol_giris_sablon || sablon.replace("bu aktı", "bu protokolu");
  if (tip === "hesab") sablon = AYAR.hesab_giris_sablon;
  if (XIDMET) sablon = sablon.replace(/Satıcı/g, "İcraçı").replace(/Alıcı/g, "Sifarişçi").replace(/təhvil verilmiş/g, "görülmüş").replace(/malların \(işlərin, xidmətlərin\)/g, "işlərin, xidmətlərin").replace(/(?<![A-Za-zƏəĞğİıÖöŞşÜüÇç])mallar(?![A-Za-zƏəĞğİıÖöŞşÜüÇç])/g, "işlər, xidmətlər");
  const d = { satici: sat.ad, satici_voen: sat.voen, alici: alc.ad, alici_voen: alc.voen, esas: esasCumle(q) };
  return sablon.replace(/\{(\w+)\}/g, (a, k) => (k in d ? d[k] : a));
}
// Hesab-faktura üçün satıcının bank rekvizitləri (istifadəçi özü daxil edir): {"VÖEN" və ya "*": {ad, kod, bvoen, mh, swift, hesab}}
let XIDMET = false;  // true: «Satıcı/Alıcı» əvəzinə «İcraçı/Sifarişçi» (xidmət satışı)
const xSat = (b) => { const s = XIDMET ? "İcraçı" : "Satıcı"; return b ? s.toLocaleUpperCase("az") : s; };
const xAlc = (b) => { const s = XIDMET ? "Sifarişçi" : "Alıcı"; return b ? s.toLocaleUpperCase("az") : s; };
const xMalAdi = () => (XIDMET ? "İşin, xidmətin adı" : "Malın / işin / xidmətin adı");
const xSatRekv = () => (XIDMET ? "İCRAÇININ BANK REKVİZİTLƏRİ" : "SATICININ BANK REKVİZİTLƏRİ");
let DIREKTORSUZ = false;  // true: imza blokunda yalnız şirkət adı, direktor sətri yoxdur
const direktorYox = (tip) => DIREKTORSUZ && _tip(tip) !== "hesab";  // seçim TTA və qiymət razılaşdırma protokolu üçündür (hesab-fakturada imza bloku başqadır)
const rolAdi = (t, tip) => (t.rol === "Direktor" && _tip(tip) === "protokol" && (AYAR.sedr_voen || []).includes(t.voen) ? "Sədr" : t.rol);
const dirSetri = (t, tip) => `${rolAdi(t, tip)}: ${t.direktor || "______________________"}`;
const REKV_SETRI = [["ad", "Bank"], ["kod", "Bank kodu"], ["bvoen", "Bankın VÖEN-i"], ["mh", "Müxbir hesab (M/H)"], ["swift", "SWIFT"], ["hesab", "Hesab nömrəsi (IBAN)"]];
async function rekvizitler() { return (await KOPRU("get", { key: "rekvizitler" })) || {}; }
function rekvizitSec(dict, voen) { return dict[voen] || dict["*"] || null; }
const edvEtiketi = (q) => (q.cemi && Math.abs(q.edv - r2(q.cemi * 0.18)) < 0.02 ? "ƏDV (18%)" : "ƏDV");

// ------------------------------------------------------------------ e-taxes sorğuları
class SessiyaXetasi extends Error {}
class ETaxes {
  constructor() { this.bearer = false; }
  async istek(metod, yol, { json, params } = {}) {
    let url = ETAX + yol;
    if (params) url += "?" + new URLSearchParams(params);
    const gozleyis = [3, 6, 12, 20, 30];
    for (let ev = 0; ev < 2; ev++) {
      let r;
      for (let i = 0; i <= gozleyis.length; i++) {
        r = await KOPRU("fetch", { url, metod, json, auth: true, bearer: this.bearer });
        if (r.sessiya) throw new SessiyaXetasi("e-taxes-ə daxil olunmayıb");
        if (!r.sebeke) break;
        if (i === gozleyis.length) throw new Error("bağlantı kəsildi");
        LOG(`  ... bağlantı kəsildi (${String(r.sebeke).slice(0, 80)}), ${gozleyis[i]} san. gözləyib yenidən cəhd edirəm (${i + 1}/${gozleyis.length})`);
        await gozle(gozleyis[i] * 1000);
      }
      // 429 = e-taxes çox tez sorğuya görə müvəqqəti saxlayır: gözləyib təkrar cəhd edilir
      for (let k = 0; r.status === 429 && k < 6; k++) {
        const g = 4 + k * 5;
        LOG(`  ... e-taxes çox sorğu aldı (429), ${g} san. gözləyirəm (${k + 1}/6)`);
        await gozle(g * 1000);
        r = await KOPRU("fetch", { url, metod, json, auth: true, bearer: this.bearer });
        if (r.sessiya) throw new SessiyaXetasi("e-taxes-ə daxil olunmayıb");
      }
      if ((r.status === 401 || r.status === 403) && !this.bearer) { this.bearer = true; continue; }
      if (r.status === 401 || r.status === 403) throw new SessiyaXetasi("Sessiya bitib. e-taxes səhifəsində yenidən daxil olun.");
      return r;
    }
  }
  async siyahi(istiqamet, dan, ya, serial) { // dan/ya: ISO; serial: yalnız bu nömrəli qaimə
    // nömrə ilə axtarışda uzun aralıq e-taxes-də 400 verə bilər: illik hissələrlə axtarılır (yeni tarixdən köhnəyə)
    if (serial && parseInt(ya.slice(0, 4)) - parseInt(dan.slice(0, 4)) >= 1) {
      const out = []; let xeta = null;
      for (let y = parseInt(ya.slice(0, 4)); y >= parseInt(dan.slice(0, 4)); y--) {
        const a = y === parseInt(dan.slice(0, 4)) ? dan : `${y}-01-01`;
        const b = y === parseInt(ya.slice(0, 4)) ? ya : `${y}-12-31`;
        try { out.push(...(await this.siyahi(istiqamet, a, b, serial))); } catch (e) { if (e instanceof SessiyaXetasi) throw e; xeta = e; }
        if (out.length) break;
      }
      if (!out.length && xeta) throw xeta;  // xəta gizlənməsin: «tapılmadı» əvəzinə səbəb göstərilsin
      return out;
    }
    // 2020-ci ilədək qaimələr e-taxes-də ayrıca (köhnə, v1) bölmədədir: aralıq iki hissəyə bölünür
    const SINIR = "2020-01-01";
    if (dan < SINIR) {
      const kohne = await this.siyahiKohne(istiqamet, dan, ya < SINIR ? ya : "2019-12-31", serial);
      const yeni = ya >= SINIR ? await this.siyahi1(istiqamet, SINIR, ya, serial) : [];
      return [...kohne, ...yeni];
    }
    return this.siyahi1(istiqamet, dan, ya, serial);
  }
  async siyahiKohne(istiqamet, dan, ya, serial) {
    const yaG = new Date(ya + "T00:00:00Z"); yaG.setUTCDate(yaG.getUTCDate() + 1);
    const yaS = yaG.toISOString().slice(0, 10).split("-").reverse().join("-");
    const govde = {
      sortBy: "creationDate", sortAsc: true,
      statuses: ["onApproval", "approved", "created", "taxInvoiceSent", "taxInvoiceCancelled", "acceptedBySystem", "taxInvoiceCreatedBySystem"],
      types: ["current", "corrected"], serialNumber: serial || null, receiverTin: null, senderTin: null, senderName: null,
      creationDateFrom: `${ddmmyyyy(dan)} 00:00`, creationDateTo: `${yaS} 00:00`, amountFrom: null, amountTo: null, offset: 0, maxCount: 100,
    };
    const netice = [];
    for (;;) {
      const r = await this.istek("POST", `/api/po/invoice/public/v1/invoice/find.${istiqamet}`, { json: govde });
      if (r.status >= 400) throw new Error("köhnə siyahı alınmadı (" + r.status + ")");
      const j = JSON.parse(r.text);
      const sira = (j.invoices || []).map((x) => ({ ...x, _kohne: true }));
      netice.push(...sira);
      if (!j.hasMore || !sira.length) break;
      govde.offset += sira.length;
    }
    return netice;
  }
  async siyahi1(istiqamet, dan, ya, serial) {
    const yaG = new Date(ya + "T00:00:00Z"); yaG.setUTCDate(yaG.getUTCDate() + 1);
    const yaS = yaG.toISOString().slice(0, 10).split("-").reverse().join("-");
    const govde = {
      sortBy: "creationDate", sortAsc: true,
      statuses: null,  // null = bütün statuslar (e-taxes-də "Bütün statuslar")
      types: ["current", "corrected"],
      kinds: ["defaultInvoice", "agent", "resale", "recycling", "taxCodex163", "taxCodex177_5", "returnInvoice", "returnByAgent",
        "returnRecycled", "exportNoteInvoice", "exciseGoodsTransfer", "advanceInvoice"],
      serialNumber: serial || null, senderTin: null, senderName: null, productName: null, productCode: null, receiverTin: null,
      receiverName: null, creationDateFrom: `${ddmmyyyy(dan)} 00:00`, creationDateTo: `${yaS} 00:00`,
      amountFrom: null, amountTo: null, offset: 0, maxCount: 50, actionOwner: null,
    };
    const STATUS_SIYAHI = ["approved", "onApproval", "updateApproval", "updateRequested", "cancelRequested", "approvedBySystem",
      "onApprovalEdited", "deactivated", "cancelationRefused", "correctionRefused"];
    const netice = []; let ilk = true, merhele = 0;
    for (;;) {
      const r = await this.istek("POST", `/api/po/invoice/public/v2/invoice/find.${istiqamet}`, { json: govde });
      if (r.status === 400 && ilk) {
        merhele++;
        if (merhele === 1) govde.statuses = STATUS_SIYAHI;                       // 2) köhnə status siyahısı
        else { Object.assign(govde, { statuses: null, types: null, kinds: null }); ilk = false; }  // 3) hamısı boş
        continue;
      }
      ilk = false;
      if (r.status >= 400) throw new Error("siyahı alınmadı (" + r.status + ")");
      const j = JSON.parse(r.text);
      const sira = j.invoices || [];
      netice.push(...sira);
      if (!j.hasMore || !sira.length) break;
      govde.offset += sira.length;
    }
    return netice;
  }
  async json(metod, yol, o) {
    const r = await this.istek(metod, yol, o);
    if (r.status >= 400) throw new Error("HTTP " + r.status);
    return JSON.parse(r.text);
  }
  async detay(q) {
    if (q._kohne) {  // 2020-ci ilədək: v1; 18% ƏDV bazası legacyAttributes.vatTaxedCost-dadır
      const d = await this.json("GET", `/api/po/invoice/public/v1/invoice/${q.id}`);
      for (const it of d.items || []) if (it.vat18 == null) it.vat18 = num((it.legacyAttributes || {}).vatTaxedCost);
      return d;
    }
    return this.detay2(q);
  }
  detay2(q) { return this.json("GET", `/api/po/invoice/public/v2/invoice/${q.id}`, { params: { sourceSystem: q.sourceSystem || "avis" } }); }
}
async function ekAl(cl, yol, o) {
  try { return await cl.json(o && o.json ? "POST" : "GET", yol, o); }
  catch (e) { if (e instanceof SessiyaXetasi) throw e; LOG(`  ! ${yol.split("/").pop().slice(0, 40)}: alınmadı (${e.message})`); return null; }
}
async function tarixceAl(cl, q) {
  const sn = q.serialNumber || "", ss = { sourceSystem: q.sourceSystem || "avis" };
  const base = `/api/po/invoice/public/v1/invoice/${q.id}`;
  const [h0, v0, t0, e0] = await Promise.all([   // 4 sorğu eyni anda
    q._kohne ? null : ekAl(cl, base + "/history", { params: ss }),   // 2019-dək qaimələrdə tarixçə/versiya e-taxes-də yoxdur (HTTP 500)
    q._kohne ? null : ekAl(cl, base + "/versions", { params: ss }),
    ekAl(cl, "/api/po/invoice/public/v1/invoice/tree", { json: { serialNumbers: [sn] } }),
    ekAl(cl, `/api/po/invoice/public/v1/invoice/get-related-invoice-tree/${sn}`),
  ]);
  const h = h0 || {}, v = v0 || {}, t = t0 || {}, e = e0 || {};
  return { sn, events: h.events || [], versions: v.versions || [], tree: t.invoiceTree || [], related: e.parentInvoiceHistories || [] };
}

// ------------------------------------------------------------------ qaimənin çevrilməsi
const KIND_AZ = {
  advanceInvoice: "Avans qaiməsi",
  defaultInvoice: "Malların, işlərin və xidmətlərin təqdim edilməsi barədə elektron qaimə-faktura",
  returnInvoice: "Malların qaytarılması barədə elektron qaimə-faktura",
};
function qaimeTipi(sn, d) {
  const t = (AYAR.tip_adlari || {})[sn.slice(0, 2)] || TIP_AZ[sn.slice(0, 2)];
  if (t) return t;
  for (const k of ["invoiceTypeName", "invoiceType", "documentType", "kind", "typeName"]) {
    let v = (d || {})[k];
    if (v && typeof v === "object") v = v.name && typeof v.name === "object" ? v.name.az : v.name;
    if (v) return KIND_AZ[String(v)] || String(v);
  }
  return sn.slice(0, 2);
}
function qaytarmaSebebi(it) {
  for (const [k, v0] of Object.entries(it)) {
    let v = v0;
    if (k.toLowerCase().includes("reason") && v != null && v !== "" && !(Array.isArray(v) && !v.length)) {
      if (v && typeof v === "object") v = v.name && typeof v.name === "object" ? v.name.az : (v.name || v.value || "");
      return String(v || "");
    }
  }
  return "";
}
function qaimeCevir(d, istiqamet, ek) {
  const sn = d.serialNumber || "";
  const mallar = (d.items || []).map((it, i) => {
    const cost = r2(num(it.cost));
    const aksiz = r2(num(it.excise)), yol = r2(num(it.roadTax));
    const edv = num(it.vat18) > 0 ? r2(num(it.vat18) * 0.18) : 0;  // ƏDV bazasına aksiz də daxildir
    const olcu = (((it.unitFromDict || {}).name || {}).az) || it.unit || "";
    return { sira: i + 1, ad: (it.productName || "").split(/\s+/).filter(Boolean).join(" "),
      kod: (it.productGroup || {}).code || "", olcu, miqdar: num(it.quantity), qiymet: num(it.pricePerUnit),
      mebleg: cost, aksiz, yol, edv, yekun: r2(cost + aksiz + edv + yol), sebeb: qaytarmaSebebi(it) };
  });
  const yekun = r2(num(d.amount)), edv = r2(num(d.vat)), cemi = r2(yekun - edv);
  const toplam = r2(mallar.reduce((a, m) => a + m.mebleg + m.aksiz + m.yol, 0));  // məbləğ + aksiz + yol vergisi
  if (Math.abs(toplam - cemi) > 0.02) LOG(`  ! ${sn}: mal sətirlərinin cəmi (${toplam}) ilə qaimənin ƏDV-siz məbləği (${cemi}) üst-üstə düşmür`);
  const s = d.sender || {}, r = d.receiver || {};
  return { seriya: sn.slice(0, 6), nomre: sn.slice(6), tarix: tarixCevir(d.createdAt),
    status: statusAz(d.status), istiqamet,
    gonderen_voen: s.tin || "", gonderen_ad: s.name || "", qebul_voen: r.tin || "", qebul_ad: r.name || "",
    esas: (d.invoiceComment || "").trim(), esas2: (d.invoiceComment2 || "").trim(), mallar, cemi, edv, yekun,
    novu: NOV_AZ[d.type] || d.type || "", tip: qaimeTipi(sn, d), versiya_no: d.version, ...tarixceXulase(ek),
    _avansdir: /advance|avans/i.test(String(d.kind || d.invoiceKind || "") + " " + qaimeTipi(sn, d)) };
}
// avans qaiməsi <-> normal qaimə bağlantısı (əlaqəli qaimələr siyahısından)
function avansBagla(q) {
  const el = q.elaqeli_siyahi || [];
  const avm = (e) => /advance|avans/i.test((e.novu || "") + " " + (e.xam || ""));
  const yaz = (e) => `${e.nomre}${e.tarix ? " (" + e.tarix + ")" : ""}`;
  q.bagli_avans = q._avansdir ? "" : el.filter(avm).map(yaz).join("; ");
  q.bagli_normal = q._avansdir ? el.filter((e) => !avm(e)).map(yaz).join("; ") : "";
  return q;
}
const SN_AC = ["serialNumber", "invoiceSerialNumber", "serial", "number", "invoiceNumber"];
const TARIX_AC = ["invoiceDate", "createdAt", "date", "operationDate", "modifiedAt", "created", "creationDate"];
const NOV_AC = ["type", "invoiceType", "relationType", "kind", "operationType", "typeName", "invoiceKind"];
const STATUS_AC = ["status", "state"];
function elaqeliAc(...kokler) {
  const out = [], gorulen = new Set();
  const ilk = (d, ac) => { for (const a of ac) { const v = d[a]; if (v != null && v !== "" && typeof v !== "object") return v; } return ""; };
  const yur = (x, ata = "") => {
    if (Array.isArray(x)) { x.forEach((i) => yur(i, ata)); return; }
    if (!x || typeof x !== "object") return;
    const sn = ilk(x, SN_AC);
    let cariAta = ata;
    if (sn) {
      const acar = [sn, String(ilk(x, TARIX_AC)), String(ilk(x, NOV_AC)), ata].join("|");
      if (!gorulen.has(acar)) {
        gorulen.add(acar);
        const tr = Object.entries(x).filter(([k, v]) => typeof v !== "object" && v &&
          ["tin", "voen", "taxpayer", "sender", "owner", "company"].some((z) => k.toLowerCase().includes(z))).map(([, v]) => String(v));
        out.push({ teref: tr.join(" / "), nomre: String(sn), tarix: tarixSaat(ilk(x, TARIX_AC)),
          novu: String(ilk(x, NOV_AC)) || TIP_AZ[String(sn).slice(0, 2)] || "",
          status: STATUS_AZ[ilk(x, STATUS_AC)] || String(ilk(x, STATUS_AC)), ata, xam: JSON.stringify(x).slice(0, 800) });
      }
      cariAta = String(sn);
    }
    for (const v of Object.values(x)) if (v && typeof v === "object") yur(v, cariAta);
  };
  kokler.forEach((k) => yur(k));
  return out;
}
function tarixceXulase(ek) {
  const r = { gonderildi: "", tesdiqlendi: "", tesdiq_eden: "", legv: "", ek, duzelis: "", duzelis_tarixi: "", duzelis_eden: "", elaqeli: "", elaqeli_siyahi: [] };
  if (!ek) return r;
  const vs = [...(ek.versions || [])].sort((a, b) => (a.versionNumber || 0) - (b.versionNumber || 0));
  if (vs.length > 1) {
    const son = vs[vs.length - 1];
    r.duzelis = `Bəli (${vs.length} versiya)`; r.duzelis_tarixi = tarixSaat(son.modifiedAt); r.duzelis_eden = son.modifiedBy || "";
  } else if (vs.length) r.duzelis = "Xeyr";
  const el = elaqeliAc(ek.tree, ek.related).filter((e) => e.nomre !== (ek.sn || ""));
  r.elaqeli_siyahi = el;
  r.elaqeli = el.map((e) => `${e.nomre} (${e.tarix}${e.novu ? ", " + e.novu : ""})`).join("; ");
  const ev = [...ek.events].sort((a, b) => String(a.modifiedAt || "").localeCompare(String(b.modifiedAt || "")));
  const gond = ev.filter((x) => x.status === "onApproval");
  const tes = ev.filter((x) => ["approved", "approvedBySystem"].includes(x.status));
  if (gond.length) r.gonderildi = tarixSaat(gond[0].modifiedAt);
  if (tes.length) { const son = tes[tes.length - 1]; r.tesdiqlendi = tarixSaat(son.modifiedAt); r.tesdiq_eden = son.userName || ""; }
  const leg = ev.filter((x) => ["deactivated"].includes(x.status) || (/cancel/i.test(x.status || "") && !/request/i.test(x.status)));
  const sil = ev.filter((x) => /delet/i.test(x.status || ""));
  const legG = ev.filter((x) => x.status === "cancelRequested");
  if (leg.length) r.legv = "Ləğv edildi: " + tarixSaat(leg[leg.length - 1].modifiedAt);
  else if (sil.length) r.legv = "Silindi: " + tarixSaat(sil[sil.length - 1].modifiedAt);
  else if (legG.length) r.legv = "Ləğvə göndərildi: " + tarixSaat(legG[legG.length - 1].modifiedAt);
  return r;
}

// ------------------------------------------------------------------ qaimələrin toplanması
async function qaimeleriTopla({ istiqamet, dan, ya, voen, nomre, sade }, progress) {
  const cl = new ETaxes();
  const yonler = { gelen: [["inbox", "Gələn"]], gonderilen: [["outbox", "Göndərilən"]] }[istiqamet] || [["inbox", "Gələn"], ["outbox", "Göndərilən"]];
  const qaimeler = [], ugursuz = [];
  const PARALEL = 6;  // eyni anda neçə qaimə işlənir
  const isle = async (x, ad, i, n) => {
    const [d, ek] = await Promise.all([cl.detay(x), sade ? null : tarixceAl(cl, x)]);
    const q = avansBagla(qaimeCevir(d, ad, ek));
    const t = iso(q.tarix);
    if (!(nomre && nomre.length) && t && !araliqda(t, dan, ya)) return null;
    if (voen && voen.length && !voen.some((v) => v === q.gonderen_voen || v === q.qebul_voen)) return null;
    LOG(`  ${i}/${n} ${q.seriya + q.nomre} ${q.tarix} ${q.status}`);
    progress && progress(++hazir, n);
    return q;
  };
  let hazir = 0;
  // qaimələri paralel götürür, nəticəni əvvəlki sıra ilə qaytarır
  const paralel = async (sira, ad, ugursuzSiyahi) => {
    const netice = new Array(sira.length).fill(null);
    let nov = 0;
    const isci = async () => {
      while (!DAYANDI()) {
        const i = nov++;
        if (i >= sira.length) return;
        try { netice[i] = await isle(sira[i], ad, i + 1, sira.length); }
        catch (e) {
          if (e instanceof SessiyaXetasi) throw e;
          LOG(`! ${sira[i].serialNumber}: götürülmədi (${String(e.message).slice(0, 90)})`);
          ugursuzSiyahi.push([sira[i], ad, i + 1, sira.length]);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALEL, sira.length) }, isci));
    return netice.filter(Boolean);
  };
  for (const [kod, ad] of yonler) {
    if (DAYANDI()) break;
    let sira;
    LOG(`Siyahı alınır: ${ad} …`);
    if (nomre && nomre.length) {  // nömrə yazılıbsa tarix aralığı lazım deyil: hər nömrə bütün illər üzrə axtarılır
      const bu = new Date().toISOString().slice(0, 10), tap = new Map();
      for (const n of nomre) {
        let tapildi = [];
        // seriya = 2 hərf + il + ay (MT2612 = 2026-dekabr): əvvəl yalnız həmin ay və növbəti ay axtarılır (tez və dəqiq)
        const m = /^[A-Z]{2}(\d{2})(\d{2})/i.exec(n);
        if (m && +m[2] >= 1 && +m[2] <= 12) {
          const il = 2000 + +m[1], ay = +m[2], son = new Date(Date.UTC(il, ay + 1, 0)).toISOString().slice(0, 10);
          try { tapildi = await cl.siyahi(kod, `${il}-${String(ay).padStart(2, "0")}-01`, son < bu ? son : bu, n); } catch (e) { if (e instanceof SessiyaXetasi) throw e; }
        }
        if (!tapildi.some((x) => x.serialNumber === n) && m && +m[2] >= 1 && +m[2] <= 12) {
          // e-taxes-in nömrə süzgəci təzə qaimələri bəzən tapmır: həmin ayın siyahısı nömrəsiz alınıb özümüz süzürük
          const il = 2000 + +m[1], ay = +m[2], son = new Date(Date.UTC(il, ay + 1, 0)).toISOString().slice(0, 10);
          try { tapildi = await cl.siyahi(kod, `${il}-${String(ay).padStart(2, "0")}-01`, son < bu ? son : bu); } catch (e) { if (e instanceof SessiyaXetasi) throw e; }
        }
        if (!tapildi.some((x) => x.serialNumber === n) && !(m && +m[2] >= 1 && +m[2] <= 12)) {  // seriyadan ay bilinmirsə: bütün illər üzrə
          try { tapildi = await cl.siyahi(kod, "2020-01-01", bu, n); } catch (e) { if (e instanceof SessiyaXetasi) throw e; }
        }
        for (const x of tapildi) if (nomre.includes(x.serialNumber)) tap.set(x.serialNumber, x);
      }
      sira = [...tap.values()];
    } else sira = await cl.siyahi(kod, dan, ya);
    if (nomre && nomre.length) sira = sira.filter((x) => nomre.includes(x.serialNumber));
    else sira = sira.filter((x) => { const t = tarixTap(x); return t === null || araliqda(t, dan, ya); });
    LOG(`${ad} qaimələr (${ddmmyyyy(dan)} - ${ddmmyyyy(ya)}): ${sira.length} ədəd`);
    hazir = 0;
    qaimeler.push(...(await paralel(sira, ad, ugursuz)));
    if (DAYANDI()) LOG("Dayandırıldı.");
  }
  if (ugursuz.length && !DAYANDI()) {
    LOG(`\n${ugursuz.length} qaimə götürülə bilmədi. 15 saniyə sonra bir də cəhd edirəm...`);
    await gozle(15000);
    const qalan = [];
    for (const [x, ad, i, n] of ugursuz) {
      try { const q = await isle(x, ad, i, n); if (q) qaimeler.push(q); } catch (e) {
        if (e instanceof SessiyaXetasi) throw e;
        LOG(`! ${x.serialNumber}: yenə götürülmədi`); qalan.push(x.serialNumber);
      }
    }
    if (qalan.length) LOG("\nGötürülməyən qaimələr: " + qalan.join(" ") + "\nBunları nömrə yazaraq təkrar götürə bilərsiniz.");
  }
  return qaimeler;
}


// ------------------------------------------------------------------ ƏDV əvəzləşməsi (bəyannamələrdən)
const AYLAR_AZ = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "İyun", "İyul", "Avqust", "Sentyabr", "Oktyabr", "Noyabr", "Dekabr"];
const BEY_NOV_AZ = { CURRENT: "Cari", CLARIFYING: "Dəqiqləşdirilmiş", CAMERAL: "Kameral" };
const BEY_STATUS_AZ = { CONFIRMED: "Təsdiqlənmiş", ON_CHECK: "Uyğunsuzluq yoxlamasında", FILED: "Təqdim edilib" };
const BEY_API = "/api/po/declaration/public/v1";

// dan/ya: "YYYY-MM". Hər ay üçün SONUNCU (qeydiyyat tarixinə görə) ƏDV bəyannaməsi: cari, dəqiqləşdirilmiş və ya kameral
async function edvBeyannameleri(cl, dan, ya, progress) {
  const [dI, dA] = dan.split("-").map(Number), [yI, yA] = ya.split("-").map(Number);
  const acar = (il, ay) => il * 12 + ay, d1 = acar(dI, dA), d2 = acar(yI, yA);
  const gor = new Map();
  for (let il = dI; il <= yI + 1; il++) {  // qeydiyyat ili hesabat ilindən sonra ola bilər
    let j;
    progress && progress(null, null, `Bəyannamə siyahısı oxunur (${il})`);
    try { j = await cl.json("GET", `${BEY_API}/declaration/list?year=${il}`); }
    catch (e) { if (e instanceof SessiyaXetasi) throw e; LOG(`! ${il}: bəyannamə siyahısı alınmadı (${e.message})`); continue; }
    for (const x of j.declarations || []) {
      const d = x.declaration;
      if (!d || !(d.taxCode === "_0300" || /Əlavə dəyər/.test(d.taxName || ""))) continue;
      const rp = d.reportingPeriod || {};
      if (rp.type !== "MONTH" || /DRAFT|DELET/i.test(d.declarationStatus || "")) continue;
      const k = acar(rp.year, rp.month);
      if (k < d1 || k > d2) continue;
      gor.set(d.registrationNumber, { il: rp.year, ay: rp.month, no: d.registrationNumber, nov: d.declarationType,
        status: d.declarationStatus, son: d.lastClarifying === "LAST", reg: (d.registrationDate || "").slice(0, 10), gonder: d.submissionDate || "", tutar: d.taxAmount });
    }
  }
  const ay = new Map();
  for (const b of gor.values()) {
    const k = acar(b.il, b.ay), c = ay.get(k);
    // e-taxes-in özünün "hesabat dövrünün sonuncu bəyannaməsi" işarəsi (lastClarifying = LAST) əsasdır; yoxdursa qeydiyyat tarixi ən gec olan
    const yaxsi = !c || (b.son !== c.son ? b.son : (b.reg + b.gonder + b.no) > (c.reg + c.gonder + c.no));
    if (yaxsi) ay.set(k, b);
  }
  return [...ay.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
}
async function beyCedvel(cl, kod, no) {
  const out = [];
  for (let off = 0; ; off += 1000) {
    let a = null, son = null;
    for (let c = 0; c < 3 && a === null; c++) {
      try { a = JSON.parse((await cl.json("GET", `${BEY_API}/calc/${kod}?reg_number=${no}&offset=${off}&maxCount=1000`)).calcPartJson || "[]"); }
      catch (e) { if (e instanceof SessiyaXetasi) throw e; son = e; await gozle(1500); }
    }
    if (a === null) throw son || new Error("cədvəl alınmadı");
    out.push(...a);
    if (a.length < 1000) break;
  }
  return out;
}
const _tarixIso = (s) => String(s || "").slice(0, 10).split("-").reverse().join(".");
async function edvEvezlesmesi({ dan, ya }, progress) {
  const cl = new ETaxes();
  progress && progress(null, null, "e-taxes-ə qoşulur");
  const bey = await edvBeyannameleri(cl, dan, ya, progress);
  progress && progress(0, bey.length, "Bəyannamələr oxunur");
  let oxunan = 0, bn = 0;
  await Promise.all(Array.from({ length: Math.min(4, bey.length) }, async () => {
    while (!DAYANDI()) {
      const i = bn++; if (i >= bey.length) return;
      const b = bey[i];
      [b.inv, b.ccd] = await Promise.all([beyCedvel(cl, "VAT_APPENDIX_1_REPORT_PERIOD_INVOICE", b.no), beyCedvel(cl, "VAT_APPENDIX_1_REPORT_PERIOD_CCD", b.no)]);
      LOG(`  ${AYLAR_AZ[b.ay - 1]} ${b.il} (${BEY_NOV_AZ[b.nov] || b.nov}): ${b.inv.length} qaimə, ${b.ccd.length} YGB`);
      progress && progress(++oxunan, bey.length, "Bəyannamələr oxunur");
    }
  }));
  // e-taxes nömrə ilə axtarışı qəbul etmir (400): qaimələr tarixə görə götürülür, nömrə ilə uyğunlaşdırılır
  const tarixler = [...new Set(bey.flatMap((b) => (b.inv || []).map((r) => String(r.documentDate || "").slice(0, 10)).filter(Boolean)))].sort();
  const lazim = new Set(bey.flatMap((b) => (b.inv || []).map((r) => r.documentSerial + r.documentNumber)));
  const ceh = new Map();
  const tap = [];  // detalı götürüləcək qaimələr
  const tarixUgursuz = [];
  let nov = 0, hazir = 0;
  const isci = async () => {
    while (!DAYANDI()) {
      const i = nov++; if (i >= tarixler.length) return;
      const g = tarixler[i];
      try { tap.push(...(await cl.siyahi("inbox", g, g)).filter((z) => lazim.has(z.serialNumber))); }
      catch (e) { if (e instanceof SessiyaXetasi) throw e; LOG(`! ${g}: qaimələr götürülmədi (${String(e.message).slice(0, 80)})`); tarixUgursuz.push(g); }
      progress && progress(++hazir, tarixler.length, "Qaimələr tarixlər üzrə axtarılır");
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, tarixler.length) }, isci));
  if (tarixUgursuz.length && !DAYANDI()) {  // uğursuz tarixlər: 20 san. sonra, ardıcıl, bir də
    LOG(`${tarixUgursuz.length} tarix götürülmədi, 20 san. sonra təkrar cəhd edirəm...`);
    progress && progress(null, null, "Götürülməyən tarixlər təkrar oxunur");
    await gozle(20000);
    for (const g of tarixUgursuz.splice(0)) {
      if (DAYANDI()) break;
      try { tap.push(...(await cl.siyahi("inbox", g, g)).filter((z) => lazim.has(z.serialNumber))); }
      catch (e) { if (e instanceof SessiyaXetasi) throw e; LOG(`! ${g}: yenə götürülmədi (${String(e.message).slice(0, 80)})`); }
    }
  }
  progress && progress(null, null, "Qaimələr hazırlanır");
  const tapUnik = [...new Map(tap.map((z) => [z.serialNumber, z])).values()];
  nov = 0; hazir = 0;
  const isci2 = async () => {
    while (!DAYANDI()) {
      const i = nov++; if (i >= tapUnik.length) return;
      const x = tapUnik[i];
      try { ceh.set(x.serialNumber, qaimeCevir(await cl.detay(x), "Gələn", null)); }
      catch (e) { if (e instanceof SessiyaXetasi) throw e; LOG(`! ${x.serialNumber}: götürülmədi (${String(e.message).slice(0, 80)})`); }
      progress && progress(++hazir, tapUnik.length, "Qaimələrin tərkibi götürülür");
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, tapUnik.length) }, isci2));
  // VÖEN -> ad: əvvəl tapılmış qaimələrdən, tapılmayanlar üçün reyestrdən (fərdi sahibkar VÖEN-i 2 ilə bitir: reyestr yoxdur)
  const adlar = {}; let oz = null;
  for (const q of ceh.values()) if (q) { if (q.gonderen_voen && q.gonderen_ad) adlar[q.gonderen_voen] = q.gonderen_ad; if (!oz && q.qebul_voen) oz = { voen: q.qebul_voen, ad: q.qebul_ad }; }
  const bilinmeyen = [...new Set(bey.flatMap((b) => (b.inv || []).filter((r) => !ceh.get(r.documentSerial + r.documentNumber)).map((r) => r.tin)).filter((t) => t && !adlar[t] && !/2$/.test(t)))];
  let rn = 0;
  await Promise.all(Array.from({ length: Math.min(4, bilinmeyen.length) }, async () => {
    while (!DAYANDI()) { const i = rn++; if (i >= bilinmeyen.length) return; const r = await reyestr(bilinmeyen[i]).catch(() => null); if (r && r.ad) adlar[bilinmeyen[i]] = r.ad; }
  }));
  const setirler = [], ygb = [], tapilmayan = [];
  for (const b of bey) {
    const ayAd = `${AYLAR_AZ[b.ay - 1]} ${b.il}`, nv = BEY_NOV_AZ[b.nov] || b.nov;
    for (const r of b.inv || []) {
      const sn = r.documentSerial + r.documentNumber;
      let q = ceh.get(sn);
      if (!q) {
        tapilmayan.push(sn);
        q = { seriya: r.documentSerial, nomre: r.documentNumber, tarix: _tarixIso(r.documentDate), istiqamet: "Gələn", status: "", tip: "", novu: "",
          gonderen_voen: r.tin || "", gonderen_ad: adlar[r.tin] || "", qebul_voen: oz ? oz.voen : "", qebul_ad: oz ? oz.ad : "", esas: "", esas2: "", elaqeli_siyahi: [],
          mallar: [{ sira: "", ad: "(qaimə e-taxes-də tapılmadı)", kod: "", olcu: "", miqdar: "", qiymet: "", mebleg: r2(num(r.amount) - num(r.vat)), edv: num(r.vat), yekun: num(r.amount), sebeb: "" }] };
      }
      setirler.push({ ...q, _bey: ayAd, _beyNov: b.reg ? `${nv}, ${_tarixIso(b.reg)}` : nv, _odenilmis: r.paidAmount, _evez: r.paidVat });
    }
    for (const c of b.ccd || []) ygb.push({ bey: ayAd, nov: nv, no: c.documentNumber, tarix: _tarixIso(c.documentDate), deyer: c.cost, edv: c.vat });
  }
  return { bey, setirler, ygb, tapilmayan };
}


// ------------------------------------------------------------------ Alış aktları (find.sent + akt məzmunu)
const AKT_API = "/api/po/invoice/public/v1/act";
const AKT_STATUS_AZ = { approved: "Təsdiqləndi", canceled: "Ləğv edilib", waitingForSellerCancelApproval: "Satıcının ləğvi təsdiqi gözlənilir",
  waitingForBuyerCancelApproval: "Alıcının ləğvi təsdiqi gözlənilir", approvedAttachment: "Təsdiqləndi (əlavə ilə)", cancellationRefused: "Ləğv rədd edilib" };
const AKT_NOV_AZ = { agriculturalProductsAct: "Kənd təsərrüfatı məhsullarının qəbulu", metalProductsAct: "Metal məmulatlarının qəbulu",
  tireProductsForDisposalAct: "Utilizasiya üçün şin məmulatlarının qəbulu", plasticProductsForDisposalAct: "Utilizasiya üçün plastik məmulatların qəbulu",
  rawhideSupply: "Xam dərinin tədarükü", wasteOils: "İşlənmiş yağların qəbulu", act: "Digər məhsulların qəbulu" };
const AKT_VERGI_AZ = { taxFree: "Vergidən azad olunan", vat18: "ƏDV 18%", vat0: "ƏDV 0%", exempt: "ƏDV-dən azad" };
async function aktSiyahisi(cl, dan, ya) { // dan/ya: ISO. Bütün statuslar (yalnız "Akt siyahısı" bölməsi)
  const yaG = new Date(ya + "T00:00:00Z"); yaG.setUTCDate(yaG.getUTCDate() + 1);
  const yaS = yaG.toISOString().slice(0, 10).split("-").reverse().join("-");
  const govde = {
    sortBy: "creationDate", sortAsc: true,
    statuses: ["approved", "waitingForSellerCancelApproval", "waitingForBuyerCancelApproval", "canceled", "approvedAttachment", "cancellationRefused"],
    types: ["current", "corrected"], serialNumber: null, sellerFin: null, sellerName: null, productName: null, productCode: null,
    kinds: ["agriculturalProductsAct", "metalProductsAct", "tireProductsForDisposalAct", "plasticProductsForDisposalAct", "rawhideSupply", "wasteOils", "act"],
    creationDateFrom: `${ddmmyyyy(dan)} 00:00`, creationDateTo: `${yaS} 00:00`, amountFrom: null, amountTo: null, offset: 0, maxCount: 100, phoneNumber: null,
  };
  const netice = [];
  for (;;) {
    const r = await cl.istek("POST", AKT_API + "/find.sent", { json: govde });
    if (r.status >= 400) throw new Error("akt siyahısı alınmadı (" + r.status + ")");
    const j = JSON.parse(r.text);
    const sira = j.acts || [];
    netice.push(...sira);
    if (!j.hasMore || !sira.length) break;
    govde.offset += sira.length;
  }
  return netice;
}
async function aktlariTopla({ dan, ya }, progress) {
  const cl = new ETaxes();
  const sira = await aktSiyahisi(cl, dan, ya);
  LOG(`Alış aktları (${ddmmyyyy(dan)} - ${ddmmyyyy(ya)}): ${sira.length} ədəd`);
  const aktlar = new Array(sira.length).fill(null), ugursuz = [];
  let nov = 0, hazir = 0;
  const isle = async (i) => {
    const x = sira[i];
    const r = await cl.istek("GET", `${AKT_API}/${x.id}`, { params: { sourceSystem: x.sourceSystem || "avis" } });
    if (r.status >= 400) throw new Error("status " + r.status);
    const d = JSON.parse(r.text);
    aktlar[i] = { ...x, ...d, status: d.status || x.status, kind: d.kind || x.kind, _items: d.items || [] };
    progress && progress(++hazir, sira.length);
  };
  const isci = async () => {
    while (!DAYANDI()) {
      const i = nov++;
      if (i >= sira.length) return;
      try { await isle(i); }
      catch (e) { if (e instanceof SessiyaXetasi) throw e; LOG(`! ${sira[i].serialNumber}: götürülmədi (${String(e.message).slice(0, 90)})`); ugursuz.push(i); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, sira.length) }, isci));
  if (ugursuz.length && !DAYANDI()) {
    LOG(`${ugursuz.length} akt götürülə bilmədi. 15 saniyə sonra bir də cəhd edirəm...`);
    await gozle(15000);
    for (const i of ugursuz.splice(0)) {
      try { await isle(i); } catch (e) { if (e instanceof SessiyaXetasi) throw e; LOG(`! ${sira[i].serialNumber}: yenə götürülmədi`); ugursuz.push(i); }
    }
  }
  return { aktlar: aktlar.filter(Boolean), alinmayan: ugursuz.map((i) => sira[i].serialNumber) };
}


// ------------------------------------------------------------------ Riskli vergi ödəyicisi yoxlaması (e-taxes açıq xidməti, giriş tələb etmir)
const RISK_URL = ETAX + "/api/po/authless/public/v1/authless/payers/risk/";
async function riskYoxla(voen) {
  const r = await KOPRU("fetch", { url: RISK_URL + encodeURIComponent(voen), metod: "GET" });
  if (!r || r.status >= 400) throw new Error("sorğu alınmadı (" + (r ? r.status : "?") + ")");
  const j = JSON.parse(r.text);
  return { risky: !!j.risky, info: j.riskyPayerInfoList || [] };
}
async function riskSiyahisi(voenler, progress) {
  const netice = new Array(voenler.length);
  let nov = 0, hazir = 0;
  const isci = async () => {
    while (!DAYANDI()) {
      const i = nov++; if (i >= voenler.length) return;
      const v = voenler[i], n = { voen: v, ad: "", risky: null, qeyd: "" };
      try {
        if (!/^\d{10}$/.test(v)) throw new Error("VÖEN 10 rəqəm olmalıdır");
        const [rk, ad] = await Promise.all([riskYoxla(v), (/2$/.test(v) ? fizikiAd(v) : reyestr(v)).catch(() => null)]);
        n.risky = rk.risky; n.ad = (ad && ad.ad) || "";
        if (rk.risky) n.qeyd = JSON.stringify(rk.info).slice(0, 300);
      } catch (e) { if (e instanceof SessiyaXetasi) throw e; n.qeyd = "yoxlanmadı: " + String(e.message).slice(0, 90); }
      netice[i] = n;
      progress && progress(++hazir, voenler.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, voenler.length) }, isci));
  return netice.filter(Boolean);
}


// ------------------------------------------------------------------ Əvəzləşməmiş qaimələr (gələn qaimələr − bəyannamələrdə göstərilənlər)
// dan/ya: "YYYY-MM". Seçilən aylarda alınmış, təsdiqlənmiş, ƏDV-li qaimələrdən heç bir ƏDV bəyannaməsinin "Əvəzləşmə üçün elektron qaimələr" cədvəlində olmayanlar
async function evezlesmemisQaimeler({ dan, ya, voen }, progress) {
  const cl = new ETaxes();
  progress && progress(null, null, "e-taxes-ə qoşulur");
  const [yI, yA] = ya.split("-").map(Number);
  const dan1 = dan + "-01", ya1 = ya + "-" + String(new Date(Date.UTC(yI, yA, 0)).getUTCDate()).padStart(2, "0");
  const bugunAy = new Date().toISOString().slice(0, 7);
  // əvəzləşmə sonrakı aylarda da edilə bilər: bəyannamələr bu günə qədər oxunur
  const bey = await edvBeyannameleri(cl, dan, bugunAy > ya ? bugunAy : ya, progress);
  const evez = new Set();
  let bn = 0, oxunan = 0;
  await Promise.all(Array.from({ length: Math.min(4, bey.length) }, async () => {
    while (!DAYANDI()) {
      const i = bn++; if (i >= bey.length) return;
      const inv = await beyCedvel(cl, "VAT_APPENDIX_1_REPORT_PERIOD_INVOICE", bey[i].no);
      for (const r of inv) evez.add(r.documentSerial + r.documentNumber);
      progress && progress(++oxunan, bey.length, "Bəyannamələr oxunur");
    }
  }));
  progress && progress(null, null, "Alınmış qaimələrin siyahısı oxunur");
  const sira = (await cl.siyahi("inbox", dan1, ya1)).filter((x) => { const t = tarixTap(x); return t === null || araliqda(t, dan1, ya1); })
    .filter((x) => !evez.has(x.serialNumber))
    .filter((x) => { const t = x.senderTin || (x.sender && x.sender.tin); return !(voen && voen.length && t) || voen.includes(String(t)); });  // satıcı VÖEN filtri (siyahıda varsa)
  const netice = [], ugursuz = [];
  let nov = 0, hazir = 0;
  await Promise.all(Array.from({ length: Math.min(8, sira.length) }, async () => {
    while (!DAYANDI()) {
      const i = nov++; if (i >= sira.length) return;
      try {
        const q = qaimeCevir(await cl.detay(sira[i]), "Gələn", null);
        const edv = r2(q.mallar.reduce((t, m) => t + (Number(m.edv) || 0), 0));
        const ok = sira[i].status ? /^(approved|approvedBySystem)$/.test(sira[i].status) : /^(Təsdiqləndi|Sistem tərəfindən təsdiqlənib)$/.test(q.status || "");
        if (ok && edv > 0 && !(voen && voen.length && !voen.includes(String(q.gonderen_voen)))) netice.push({ ...q, _edv: edv, _cemi: r2(q.mallar.reduce((t, m) => t + (Number(m.mebleg) || 0), 0)), _yekun: r2(q.mallar.reduce((t, m) => t + (Number(m.yekun) || 0), 0)) });
      } catch (e) { if (e instanceof SessiyaXetasi) throw e; ugursuz.push(sira[i].serialNumber); }
      progress && progress(++hazir, sira.length, "Qaimələr yoxlanılır");
    }
  }));
  netice.sort((a, b) => iso(a.tarix).localeCompare(iso(b.tarix)) || (a.seriya + a.nomre).localeCompare(b.seriya + b.nomre));
  return { qaimeler: netice, ugursuz, beySayi: bey.length, cemiQaime: (sira.length + 0) };
}
