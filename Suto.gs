/**
 * Dia pékműhelye – közös sütőprogramok a suto.html oldalhoz.
 *
 * KÜLÖN Google-táblázathoz tartozik ("Sütőprogramok"), a rendelésekhez nincs köze.
 *
 * Első használat:
 *  1. Futtasd egyszer a "telepites" függvényt.
 *  2. A táblázat Beállítások lapján a B2 cellába írj egy legalább 6 karakteres PIN-t.
 *  3. Bevezetés → Új bevezetés → Webalkalmazás. Végrehajtás: Én. Hozzáférés: Bárki.
 *
 * Olvasni bárki tud, aki ismeri a címet. Menteni és törölni csak a PIN-nel lehet.
 */

const LAPOK = { prog: 'Programok', elo: 'Előzmények', beall: 'Beállítások' };
const MAX_PROGRAM = 100;
const MAX_HIBA = 10;        // ennyi hibás PIN után
const ZAR_MP = 15 * 60;     // ennyi ideig nem lehet menteni

function telepites() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone('Europe/Budapest');
  const lap = (nev, fejlec) => {
    const s = ss.getSheetByName(nev) || ss.insertSheet(nev);
    if (s.getLastRow() === 0) {
      s.appendRow(fejlec);
      s.getRange(1, 1, 1, fejlec.length).setFontWeight('bold');
      s.setFrozenRows(1);
    }
    return s;
  };
  lap(LAPOK.prog, ['Név', 'Verzió', 'Módosítva', 'Adat (ne írd át kézzel)']).getRange('A2:A').setNumberFormat('@');
  lap(LAPOK.elo, ['Mikor', 'Mi történt', 'Név', 'Adat']).getRange('C2:C').setNumberFormat('@');
  const b = lap(LAPOK.beall, ['Beállítás', 'Érték']);
  b.getRange('B2').setNumberFormat('@');
  if (b.getLastRow() === 1) b.getRange('A2').setValue('PIN a mentéshez (legalább 6 karakter)');
}

function doGet() {
  try { return valasz({ ok: true, programok: lista() }); }
  catch (err) { return valasz({ ok: false, hiba: 'A programok nem olvashatók.' }); }
}

function doPost(e) {
  const zar = LockService.getScriptLock();
  try {
    zar.waitLock(15000);
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const hiba = pinHiba(d.pin);
    if (hiba) return valasz(hiba);
    if (d.muvelet === 'ment') return valasz(ment(d));
    if (d.muvelet === 'torol') return valasz(torol(d));
    return valasz({ ok: false, hiba: 'Ismeretlen művelet.' });
  } catch (err) {
    return valasz({ ok: false, hiba: (err && err.message) || 'Ismeretlen hiba.' });
  } finally {
    try { zar.releaseLock(); } catch (x) {}
  }
}

function pinHiba(kapott) {
  const jo = String(SpreadsheetApp.getActive().getSheetByName(LAPOK.beall).getRange('B2').getValue()).trim();
  if (jo.length < 6) return { ok: false, hiba: 'A táblázatban még nincs legalább 6 karakteres PIN beállítva.' };
  const cache = CacheService.getScriptCache();
  const db = Number(cache.get('pinhiba') || 0);
  if (db >= MAX_HIBA) return { ok: false, hiba: 'Túl sok hibás PIN. Próbáld újra negyedóra múlva.' };
  if (String(kapott || '').trim() === jo) return null;
  cache.put('pinhiba', String(db + 1), ZAR_MP);
  return { ok: false, kod: 'pin', hiba: 'Hibás PIN.' };
}

function sorok() {
  const s = SpreadsheetApp.getActive().getSheetByName(LAPOK.prog);
  if (!s || s.getLastRow() < 2) return [];
  return s.getRange(2, 1, s.getLastRow() - 1, 4).getValues().map((r, i) => {
    try { return { sor: i + 2, v: Number(r[1]) || 0, adat: ellenoriz(JSON.parse(r[3])), nyers: r[3] }; }
    catch (x) { return null; } // hibás vagy üres sor kimarad
  }).filter(Boolean);
}

function lista() {
  return sorok().map(r => Object.assign({}, r.adat, { v: r.v }))
    .sort((a, b) => a.name.localeCompare(b.name, 'hu'));
}

function ment(d) {
  const p = ellenoriz(d.adat), json = JSON.stringify(p);
  const mind = sorok(), regi = mind.find(r => r.adat.name === p.name);
  if (regi && JSON.stringify(regi.adat) === json) return { ok: true, v: regi.v, programok: lista() };
  if (regi && regi.v !== Number(d.alap)) return { ok: false, kod: 'utkozes', v: regi.v, programok: lista() };
  if (!regi && mind.length >= MAX_PROGRAM) throw new Error('Betelt a lista, törölj egy régi programot.');
  const s = SpreadsheetApp.getActive().getSheetByName(LAPOK.prog), most = new Date();
  const v = Math.max(most.getTime(), regi ? regi.v + 1 : 0);
  naplo('Mentés', p.name, json);
  const ertek = [p.name, v, most, json];
  if (regi) s.getRange(regi.sor, 1, 1, 4).setValues([ertek]); else s.appendRow(ertek);
  return { ok: true, v: v, programok: lista() };
}

function torol(d) {
  const r = sorok().find(x => x.adat.name === String(d.nev));
  if (!r) return { ok: true, programok: lista() };
  if (r.v !== Number(d.alap)) return { ok: false, kod: 'utkozes', v: r.v, programok: lista() };
  naplo('Törlés', r.adat.name, r.nyers);
  SpreadsheetApp.getActive().getSheetByName(LAPOK.prog).deleteRow(r.sor);
  return { ok: true, programok: lista() };
}

function naplo(mi, nev, json) {
  SpreadsheetApp.getActive().getSheetByName(LAPOK.elo).appendRow([new Date(), mi, nev, json]);
}

// Csak ismert mezők és valódi számok kerülhetnek a táblázatba.
function ellenoriz(p) {
  const szam = (x, min, max) => {
    if (typeof x !== 'number' || !isFinite(x) || x < min || x > max) throw new Error('Hibás érték a programban.');
    return x;
  };
  const sor = (t, db) => {
    if (!Array.isArray(t) || t.length > db) throw new Error('Hibás program.');
    return t.map(r => {
      const k = [szam(r[0], 0, 999), szam(r[1], 0, 999)];
      if (r[2] === true) k.push(true);
      return k;
    });
  };
  const nev = String((p && p.name) || '').replace(/[\u0000-\u001f]/g, ' ').trim().replace(/^[=+\-@'\s]+/, '').slice(0, 60).trim();
  if (!nev) throw new Error('Adj nevet a programnak.');
  return { name: nev, time: szam(p.time, 1, 250), pre: szam(p.pre, 10, 270), load: szam(p.load, 1, 3),
    temp: sor(p.temp, 3), steam: sor(p.steam, 9), fan: sor(p.fan, 2), flap: sor(p.flap, 2) };
}

function valasz(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
