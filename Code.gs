/**
 * Dia pékműhelye – rendelésgyűjtő a Google-táblázathoz.
 *
 * Mit csinál:
 *  - A weboldal innen kéri le a termékeket és az árakat (Termékek lap).
 *  - A leadott rendeléseket beírja a Rendelések és a Tételek lapra.
 *  - A Sütési lista lap naponként összesíti, miből hány darab kell.
 *  - Minden új rendelésről e-mailt küld (Beállítások lap).
 *
 * Első használat: futtasd egyszer a "setup" függvényt, utána telepítsd webalkalmazásként.
 */

const LAP = {
  termekek: 'Termékek',
  rendelesek: 'Rendelések',
  tetelek: 'Tételek',
  beallitasok: 'Beállítások',
  sutes: 'Sütési lista',
  szunnapok: 'Szünnapok',
};
const ALLAPOTOK = ['Új', 'Elkészült', 'Átadva', 'Lemondva'];
const TZ = 'Europe/Budapest';

/* ---------- Egyszeri beállítás ---------- */

function setup() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ);
  const lap = (nev, fejlec) => {
    const s = ss.getSheetByName(nev) || ss.insertSheet(nev);
    if (fejlec && s.getLastRow() === 0) {
      s.appendRow(fejlec);
      s.getRange(1, 1, 1, fejlec.length).setFontWeight('bold').setBackground('#f3e3d3');
      s.setFrozenRows(1);
    }
    return s;
  };

  const t = lap(LAP.termekek, ['Termék', 'Ár (Ft)', 'Elérhető (IGEN/NEM)', 'Rövid leírás']);
  if (t.getLastRow() === 1) {
    t.getRange(2, 1, 2, 4).setValues([
      ['Vadkovászos kenyér 750 g', 1200, 'IGEN', ''],
      ['Vadkovászos kifli', '', 'IGEN', ''],
    ]);
  }
  t.getRange('C2:C200').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['IGEN', 'NEM'], true).build());

  const r = lap(LAP.rendelesek, ['Leadva', 'Azonosító', 'Név', 'Telefon', 'Átvétel napja',
    'Átvétel ideje', 'Tételek', 'Összeg (Ft)', 'Megjegyzés', 'Állapot']);
  r.getRange('J2:J5000').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(ALLAPOTOK, true).build());
  r.getRange('A2:A5000').setNumberFormat('yyyy.mm.dd hh:mm');
  r.getRange('E2:E5000').setNumberFormat('yyyy.mm.dd (dddd)');

  const te = lap(LAP.tetelek, ['Azonosító', 'Átvétel napja', 'Termék', 'Darab', 'Állapot']);
  te.getRange('B2:B20000').setNumberFormat('yyyy.mm.dd');

  const z = lap(LAP.szunnapok, ['Első nap', 'Utolsó nap (ha több nap)', 'Megjegyzés (a vevők is látják)']);
  z.getRange('A2:B500').setNumberFormat('yyyy.mm.dd (dddd)');

  const b = lap(LAP.beallitasok, ['Beállítás', 'Érték']);
  if (b.getLastRow() === 1) {
    b.getRange(2, 1, 3, 2).setValues([
      ['Értesítési e-mail (vesszővel több is lehet)', Session.getActiveUser().getEmail() || ''],
      ['Legkorábbi átvétel (hány nap múlva)', 1],
      ['Rendelés fogadása (IGEN/NEM)', 'IGEN'],
    ]);
    b.autoResizeColumn(1);
  }

  // A Sütési lista (A1) és a Tételek!E2 képletét a táblázatban kézzel kell beírni,
  // mert a magyar területi beállítás mellett a szkriptből beírt képlet hibás lesz:
  //   Sütési lista!A1: =IFERROR(QUERY(FILTER('Tételek'!B2:D;'Tételek'!B2:B>=TODAY();'Tételek'!E2:E<>"Lemondva");"select Col1, Col2, sum(Col3) group by Col1, Col2 order by Col1, Col2 label Col1 'Nap', Col2 'Termék', sum(Col3) 'Darab'";0);"Nincs közelgő rendelés")
  //   Tételek!E2:       =ARRAYFORMULA(IF(A2:A="";"";IFERROR(VLOOKUP(A2:A;'Rendelések'!B:J;9;0);"")))
  lap(LAP.sutes, null); // a naptárat és az összesítőt lásd a README-ben

  const lap1 = ss.getSheetByName('Munkalap1') || ss.getSheetByName('Sheet1');
  if (lap1 && lap1.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(lap1);
}

/* ---------- Webes végpontok ---------- */

function doGet() {
  return valasz({ ok: true, ...nyilvanosAdatok() });
}

function doPost(e) {
  const zar = LockService.getScriptLock();
  try {
    zar.waitLock(15000);
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.website) return valasz({ ok: true, id: '-' }); // spamcsapda: robotok töltik ki
    return valasz(rendelesFelvetele(d));
  } catch (err) {
    return valasz({ ok: false, hiba: hibaSzoveg(err) });
  } finally {
    try { zar.releaseLock(); } catch (x) {}
  }
}

/* ---------- Logika ---------- */

function nyilvanosAdatok() {
  const b = beallitasok();
  return {
    termekek: termekek().filter(p => p.elerheto).map(p => ({ nev: p.nev, ar: p.ar, leiras: p.leiras })),
    minNap: b.minNap,
    zart: szunnapok(),
    nyitva: b.nyitva,
  };
}

function rendelesFelvetele(d) {
  const b = beallitasok();
  if (!b.nyitva) throw new Error('Jelenleg nem fogadunk rendelést.');

  const nev = tiszta(d.nev, 60);
  const tel = tiszta(d.telefon, 20);
  const megj = tiszta(d.megjegyzes, 300);
  if (nev.length < 2) throw new Error('Add meg a neved.');
  if (!/^[+0-9 ()\/-]{6,20}$/.test(tel)) throw new Error('A telefonszám nem tűnik helyesnek.');

  const m = String(d.nap || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error('Válassz átvételi napot.');
  const nap = new Date(+m[1], +m[2] - 1, +m[3]);
  const ma = new Date(); ma.setHours(0, 0, 0, 0);
  const legkorabbi = new Date(ma); legkorabbi.setDate(ma.getDate() + b.minNap);
  if (nap < legkorabbi) throw new Error('Erre a napra már nem tudunk rendelést vállalni.');
  const zart = szunnapok().find(z => z.nap === m[0]);
  if (zart) throw new Error('Erre a napra nem fogadunk rendelést' + (zart.ok ? ' (' + zart.ok + ')' : '') + '. Válassz másik napot.');
  // Az időpont nem kötelező (a weboldal jelenleg csak napot kér).
  const ido = String(d.ido || '');
  if (ido && !/^([01]\d|2[0-3]):[0-5]\d$/.test(ido)) throw new Error('Az időpont nem tűnik helyesnek.');

  // Gyors ismétlődés ellen: egy telefonszámról óránként legfeljebb 5 rendelés.
  const cache = CacheService.getScriptCache();
  const kulcs = 'tel:' + tel.replace(/\D/g, '');
  const db = Number(cache.get(kulcs) || 0);
  if (db >= 5) throw new Error('Túl sok rendelés rövid idő alatt. Próbáld később.');

  const kinalat = {};
  termekek().filter(p => p.elerheto).forEach(p => { kinalat[p.nev] = p; });
  const tetelek = (Array.isArray(d.tetelek) ? d.tetelek : []).slice(0, 20).map(t => {
    const p = kinalat[String(t.nev)];
    const q = Math.floor(Number(t.db));
    if (!p) throw new Error('Az egyik termék már nem rendelhető. Frissítsd az oldalt.');
    if (!(q >= 1 && q <= 50)) throw new Error('Termékenként 1–50 darabot lehet rendelni.');
    return { nev: p.nev, db: q, ar: p.ar };
  });
  if (!tetelek.length) throw new Error('Válassz legalább egy terméket.');

  let osszeg = 0, arazatlan = false;
  tetelek.forEach(t => { if (t.ar === null) arazatlan = true; else osszeg += t.ar * t.db; });

  const id = 'R' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase();
  const ss = SpreadsheetApp.getActive();
  const r = ss.getSheetByName(LAP.rendelesek);
  r.appendRow([new Date(), id, szoveg(nev), "'" + tel, nap, ido ? "'" + ido : '',
    tetelek.map(t => t.db + ' × ' + t.nev).join(', '),
    osszeg + (arazatlan ? ' + árazatlan' : ''), szoveg(megj), 'Új']);

  // A Tételek lap E oszlopában egyetlen ARRAYFORMULA keresi ki az állapotot, ezért az új sort
  // az A oszlop utolsó kitöltött cellája alá írjuk (a getLastRow a képlet miatt nem megbízható).
  const te = ss.getSheetByName(LAP.tetelek);
  const kezd = te.getRange('A:A').getValues().filter(r => String(r[0]) !== '').length + 1;
  te.getRange(kezd, 1, tetelek.length, 4).setValues(tetelek.map(t => [id, nap, t.nev, t.db]));

  cache.put(kulcs, String(db + 1), 3600);
  ertesites(b.email, { id, nev, tel, nap, ido, tetelek, osszeg, arazatlan, megj });

  return { ok: true, id, osszeg, arazatlan };
}

function ertesites(cimek, o) {
  if (!cimek) return;
  const napSz = Utilities.formatDate(o.nap, TZ, 'yyyy.MM.dd');
  const sorok = [
    'Új rendelés érkezett (' + o.id + ')', '',
    'Név: ' + o.nev, 'Telefon: ' + o.tel, 'Átvétel: ' + napSz + (o.ido ? ' ' + o.ido : ''), '',
    ...o.tetelek.map(t => '  ' + t.db + ' × ' + t.nev),
    '', 'Összeg: ' + o.osszeg + ' Ft' + (o.arazatlan ? ' + árazatlan tétel' : ''),
  ];
  if (o.megj) sorok.push('Megjegyzés: ' + o.megj);
  sorok.push('', 'Táblázat: ' + SpreadsheetApp.getActive().getUrl());
  try {
    MailApp.sendEmail(cimek, 'Új rendelés: ' + o.nev + ' – ' + napSz + (o.ido ? ' ' + o.ido : ''), sorok.join('\n'));
  } catch (err) { console.warn('E-mail küldése nem sikerült: ' + err); }
}

/* ---------- Segédek ---------- */

function termekek() {
  const s = SpreadsheetApp.getActive().getSheetByName(LAP.termekek);
  if (!s || s.getLastRow() < 2) return [];
  return s.getRange(2, 1, s.getLastRow() - 1, 4).getValues()
    .filter(r => String(r[0]).trim())
    .map(r => {
      const ar = (r[1] === '' || r[1] === null) ? null : Number(r[1]);
      return {
        nev: String(r[0]).trim(),
        ar: (ar !== null && isFinite(ar) && ar >= 0) ? Math.round(ar) : null,
        elerheto: String(r[2]).trim().toUpperCase() !== 'NEM',
        leiras: String(r[3] || '').trim(),
      };
    });
}

// A Szünnapok lapon megadott napok (egy nap vagy időszak), a mai naptól kezdve, 'yyyy-MM-dd' formában.
function szunnapok() {
  const s = SpreadsheetApp.getActive().getSheetByName(LAP.szunnapok);
  if (!s || s.getLastRow() < 2) return [];
  const ma = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const napok = {};
  s.getRange(2, 1, s.getLastRow() - 1, 3).getValues().forEach(r => {
    if (!(r[0] instanceof Date)) return;
    const vege = r[1] instanceof Date && r[1] >= r[0] ? r[1] : r[0];
    const ok = String(r[2] || '').trim().slice(0, 80);
    const d = new Date(r[0]);
    for (let i = 0; i < 400 && d <= vege; i++, d.setDate(d.getDate() + 1)) {
      const k = Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
      if (k >= ma) napok[k] = ok;
    }
  });
  return Object.keys(napok).sort().map(k => ({ nap: k, ok: napok[k] }));
}

function beallitasok() {
  const s = SpreadsheetApp.getActive().getSheetByName(LAP.beallitasok);
  const v = s ? s.getRange(2, 2, 3, 1).getValues().map(r => r[0]) : [];
  const minNap = Math.max(0, Math.floor(Number(v[1])));
  return {
    email: String(v[0] || '').trim(),
    minNap: isFinite(minNap) ? minNap : 1,
    nyitva: String(v[2] || 'IGEN').trim().toUpperCase() !== 'NEM',
  };
}

function tiszta(v, max) { return String(v || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max); }
// Ne lehessen képletet becsempészni a táblázatba.
function szoveg(v) { return /^[=+\-@]/.test(v) ? "'" + v : v; }
function hibaSzoveg(err) { return (err && err.message) ? err.message : 'Ismeretlen hiba.'; }
function valasz(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
