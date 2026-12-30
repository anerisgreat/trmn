// names.js — from a typed name to a person: how it is written, which seed it has, male or female.
// The same name always gives the same person within a season, however it is typed. Runs in Node too.
// Once a season is on air, do not change the answer for any name (scripts/season.mjs checks a sample).
import { FEMALE, MALE } from './names-data.js';
import { WOMEN, MEN } from './friends.js';
import { latest, seasonSeed } from './seasons.js';

const list = s => s.trim().split(/\s+/);
const OURS = { F: list(WOMEN.toUpperCase()), M: list(MEN.toUpperCase()) };      // edited by hand, wins over everything below
// Names from Israel, where the American records are thin or wrong. Names used for both (Gal, Yuval, Shai…) stay a coin toss.
const MORE = {
  F: list(`ADI ADINA AVIGAIL AVIVA AVITAL AYALA AYELET BATYA BRACHA CARMIT DAFNA DAFNI DALIT DANA DANIT DEVORAH DIKLA DORIT EDNA EFRAT EINAT EINAV ELINOR ESTI GALI GALIT GEULA GILI GILIT HADAS HADASSAH HAGAR HAGIT HILA HILLA HODAYA IDIT ILANA ILANIT INBAL INBAR IRIT KARNI KEREN KINNERET
    LEAT LIAT LIHI LILACH LIMOR LIRAZ LITAL MAAYAN MALKA MAYAAN MERAV MEITAL MICHAL MICHAELA MIKA MIRI MOR MORAN MORIYA NAAMA NAAMAH NETA NILI NIRA NIRIT NITZAN NOA NOGA NOY NURIT OFRA OFRIT ORIT ORLI ORLY ORNA ORNIT OSNAT PNINA REUT RIVKA RONIT ROTEM RUTI SAPIR SARIT SHANI SHARON SHELLY SHIFRA SHIR SHIRA SHIRLEY SHLOMIT SHOSHANA SHULA SHULAMIT SIGAL SIGALIT SIVAN SMADAR STAV
    TAL-LI TALI TALIA TALYA TEHILA TIKVA TIRZA TIRTZA TZIPI TZIPORA TZVIA VARDA VERED YAARA YAEL YAFA YAFFA YAMIT YEHUDIT YFAT YIFAT YOCHEVED ZEHAVA ZIVA ZOHARA
    חן הן אלה תום ואלרי ניבה תמר ירדן לו אביגיל אביבה אביטל איילה איילת אילנה אילת אילנית אורית אורלי אורנה אסנת אסתר אפרת בתיה גלי גלית דבורה דליה דלית דנה דנית דפנה דקלה דורית הדס הדסה הדר הילה הגר הגית ורד ורדה זהבה זיוה חגית חוה חיה חנה טלי טליה יעל יערה יפה יפעת יהודית כרמית כרמל כנרת כרן קרן ליאת ליהי לילך לימור לירז ליטל לאה מאיה מיה מיכל מיטל מיכאלה מיקה מירב מרב מירי מרים מעין מור מורן מוריה נגה נוגה נועה נעמה נעמי נטע נילי נירית נורית ניצן סיגל סיגלית סיון סמדר ספיר סתיו עדי עדינה עדנה עידית עינב עינת ענבל ענבר ענת עפרה פנינה צביה ציפי ציפורה קרני רבקה רוני רונית רות רותי רותם רחל רינת רעות שגית שולמית שושנה שיר שירה שירלי שלומית שני שרה שרית שרון תהילה תקוה תרצה`),
  M: list(`ADAM AHARON ALON AMICHAI AMIR AMIT AMITAI AMNON AMOS ARIK ARYEH ASAF ASSAF AVI AVIAD AVICHAI AVIHAI AVIEL AVISHAI AVIV AVNER AVRAHAM AVSHALOM BARAK BENNY BENTZI BINYAMIN BOAZ CHAIM HAIM DORON DROR DUDI DUDU EFI EFRAIM EHUD EITAN EITHAN ELAD ELDAD ELI ELIAV ELIRAN ELISHA ELIYAHU EREZ ERAN EYAL EYTAN GABI GADI GAD GIL GILAD GIORA GUR HAGAI HANAN HAREL HEZI IDAN IDO ILAN ITAI ITAMAR ITZIK ITZHAK KOBI LIOR LIRAN MATAN MATI MEIR MENACHEM MENASHE MENI MICHA MICKY MOSHE MOTI NAFTALI NAHUM NATAN NATI NAVE NEHORAY NETANEL NIMROD NISSIM NITAI NIV NOAM
    OFER OFIR OHAD OMER OMRI ORAN OREN ORI OR OZ PINI PINCHAS RAFI RAM RAMI RAN RANI RAZ ROI ROEE ROEI RON RONEN ROTAN RUVEN REUVEN SAAR SAGI SEFI SHACHAR SHAHAR SHALOM SHAUL SHAY SHIMI SHIMON SHLOMI SHLOMO SHMUEL SHMULIK TAMIR TOMER TSVIKA TZACHI TZVI TZVIKA UDI UZI UZIEL YAAKOV YAIR YAKI YAKOV YANIV YARIV YARON YEHONATAN YEHOSHUA YEHUDA YIFTACH YIGAL YINON YISRAEL YITZHAK YOAV YOCHAI YOEL YOGEV YONATAN YONI YORAM YOSEF YOSSI YOTAM YUDA ZEEV ZEV ZIV ZIVAN
    אנר פרדי גיא יאיר נדב נתן ג'ורדן אורי ניר איתי בן אביב אבי אביעד אביחי אביאל אבישי אבנר אברהם אבשלום אדם אהוד אהרון אהרן אופיר אופק אור אורן אוהד אייל איל אילן איתן איתמר אלון אלי אליהו אלירן אלעד אלישע אמיר אמיתי אמיחי אמנון אסף אריה אריאל אריק ארז ברק בועז בנימין בני ברוך גבי גבריאל גד גדי גיל גילעד גיורא דוד דודי דורון דניאל דן דני דרור הראל זאב זיו חגי חיים חנן טל טומר יאיר יאקי יגאל יהודה יהונתן יהושע יואב יואל יובל יוחאי יוגב יונתן יוני יוסי יוסף יורם יותם יניב ינון יעקב יפתח יצחק יריב ירון ישראל כפיר לביא ליאור לירן מאיר מוטי מיכאל מיכה מנחם מני משה מתן מתי נבו נועם נחום ניב נמרוד נסים ניסים נפתלי נתנאל סהר סער עדו עידו עידן עוז עוזי עומר עומרי עופר עמוס עמית עמרי ערן פיני פנחס צבי ציון קובי ראובן רועי רון רונן רז רם רמי רן רפי רפאל שאול שגיא שחר שי שלום שלומי שלמה שמואל שמעון תומר תמיר`),
};
const BOTH = new Set(list(`GAL YUVAL SHAI ARIEL CARMEL HADAR LIRON NOFAR NEVO OFEK PELEG RONI SHAKED TAL TZUR AMIR-LI EDEN DANIEL-LI LIOR-LI ZOHAR אביה אדר ארבל גל גפן הדרי טל יובל לירון עדן עומרית פלג רוני שקד אריאל דניאלי ליאורי זוהר`));

let table = null;
function known() {
  if (table) return table; table = new Map();
  for (const [sex, packed] of [[0, FEMALE], [1, MALE]]) { let last = ''; for (const [, n, rest] of packed.matchAll(/([a-z])([^a-z]*)/g)) table.set(last = last.slice(0, n.charCodeAt(0) - 97) + rest, sex); }
  for (const n of BOTH) table.delete(n);
  for (const from of [MORE, OURS]) { for (const n of from.F) table.set(n, 0); for (const n of from.M) table.set(n, 1); }
  return table;
}
/** 0 female, 1 male, null when unknown or used for both. `first` in capitals. */
export function sexOf(first) { const t = known(); return t.get(first) ?? t.get(first.replace(/['-]/g, '')) ?? t.get(first.split('-')[0]) ?? null; }

const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); return (h ^ h >>> 16) >>> 0; };
const title = w => w.toLowerCase().replace(/(^|[-'])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

/** What was typed → { key, first, last, known } or null when no letter is left. `key` decides the person. */
export function readName(typed) {
  const plain = s => s.normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05bd\u05bf-\u05c7]/g, '').normalize('NFC');
  const tidy = String(typed ?? '').normalize('NFC').replace(/[’‘`´׳]/g, "'").replace(/[‐-―־]/g, '-').replace(/_/g, ' ').replace(/[\s+,/]+/g, ' ').replace(/[^\p{L}\p{M}'\- ]+/gu, '')
    .split(/\s+/).map(w => w.replace(/^[-']+|[-']+$/g, '')).filter(Boolean).slice(0, 4).join(' ').slice(0, 40).trim();
  if (!/\p{L}/u.test(tidy)) return null;
  const words = tidy.split(' ').map(title), key = plain(tidy).toUpperCase();
  return { key, first: words[0], last: words.slice(1).join(' ') || null, known: title(key.split(' ')[0]) };
}
/** The person of that name in a season → { seed, sex, first, last, known, key } or null. */
export function castName(typed, season = latest()) {
  const n = readName(typed); if (!n) return null; const seed = hash(`${seasonSeed(season)}|${n.key}`);
  return { ...n, seed, sex: sexOf(n.key.split(' ')[0]) ?? (hash(`SEX|${n.key}`) >>> 7) % 2 };
}
