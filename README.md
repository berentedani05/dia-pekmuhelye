# Dia pékműhelye – rendelőoldal

Élő oldal: https://berentedani05.github.io/dia-pekmuhelye/

## Felépítés

- `index.html`, `logo.jpg`, `icon.png`: a weboldal (GitHub Pages teszi közzé a `main` ágról).
- `Code.gs`: a „Dia pékműhelye – rendelések” Google-táblázathoz tartozó Apps Script (Bővítmények → Apps Script).
  Ez fogadja a rendeléseket, és webalkalmazásként fut. A címe az `index.html` fájlban az `API` változóban van.
  Ez a fájl csak másolat: a ténylegesen futó kód az Apps Script-szerkesztőben van.

## Ha a Code.gs módosul

1. Másold be az új kódot az Apps Script-szerkesztőbe, és mentsd.
2. **Bevezetés → Bevezetések kezelése → ceruza ikon → Verzió: Új verzió → Bevezetés.** Az URL nem változik.

## A táblázat lapjai

| Lap | Mire való? |
|---|---|
| Termékek | Név, ár, elérhető-e (IGEN/NEM), rövid leírás. Ezt látja a weboldal. |
| Rendelések | Minden beérkezett rendelés. Az **Állapot** oszlop: Új / Elkészült / Átadva / Lemondva. |
| Tételek | Rendelésenként a termékek soronként (ebből készül a sütési lista). |
| Szünnapok | Napok vagy időszakok, amikorra nem lehet rendelni: Első nap, Utolsó nap (ha egy nap, üresen hagyható), Megjegyzés (a vevők is látják). Az oldal figyelmeztet, a rendelésfogadó elutasítja. |
| Beállítások | Értesítési e-mail, legkorábbi átvétel (hány nap múlva), rendelésfogadás be/ki. |
| Sütési lista | Fent 5 hetes naptár (ezen a héten kezdve): naponta a rendelések névvel, alul összesített darabszám. Alatta (A14-től) összesítő lista a közelgő napokról. A lemondottak nem számítanak bele. |

A képletek a táblázatban vannak, mert a magyar területi beállítás miatt a szkriptből beírt képletek hibásak lennének:

- **Sütési lista!A14** (összesítő lista):
  `=IFERROR(QUERY(FILTER('Tételek'!B2:D;'Tételek'!B2:B>=TODAY();'Tételek'!E2:E<>"Lemondva");"select Col1, Col2, sum(Col3) group by Col1, Col2 order by Col1, Col2 label Col1 'Nap', Col2 'Termék', sum(Col3) 'Darab'";0);"Nincs közelgő rendelés")`
- **Tételek!E2:**
  `=ARRAYFORMULA(IF(A2:A="";"";IFERROR(VLOOKUP(A2:A;'Rendelések'!B:J;9;0);"")))`

### Naptár (Sütési lista, A1:G11)

- A1:G1: a hét napjai. A2: `=TODAY()-WEEKDAY(TODAY();2)+1`, B2…G2: `=A2+1` stb.; A4: `=G2+1` (a következő hetek ugyanígy).
- A páros sorok a dátumok, alattuk (3., 5., 7., 9., 11. sor) a napi tartalom. A3 képlete (jobbra és lefelé másolható):

`=LET(d;A2;q;IFERROR(QUERY(FILTER('Tételek'!$C$2:$D;'Tételek'!$B$2:$B=d;'Tételek'!$E$2:$E<>"Lemondva");"select Col1, sum(Col2) group by Col1 label sum(Col2) ''";0);"");o;IFERROR(FILTER('Rendelések'!$C$2:$C&": "&'Rendelések'!$G$2:$G;'Rendelések'!$E$2:$E=d;'Rendelések'!$J$2:$J<>"Lemondva");"");IF(INDEX(q;1;1)="";"";TEXTJOIN(CHAR(10);TRUE;o)&CHAR(10)&CHAR(10)&"Összesen:"&CHAR(10)&TEXTJOIN(CHAR(10);TRUE;ARRAYFORMULA(INDEX(q;;2)&" × "&INDEX(q;;1)))))`

## Sütőprogram-tervező

- `suto.html`: a DEBAG DiLa sütő programtervezője, https://diapekmuhelye.hu/suto.html (a rendelőoldal nem hivatkozik rá).
- `Suto.gs`: a közös mentés háttérkódja. **Külön** „Sütőprogramok” Google-táblázathoz tartozik, nem a rendelésekhez.
  A telepítés lépései a fájl elején vannak. A PIN a táblázat Beállítások lapján van, ide soha ne kerüljön be.
- Régi változat visszaállítása: az Előzmények lap „Adat” cellájának tartalmát másold a Programok lap megfelelő sorának „Adat” cellájába, és a „Verzió” számát növeld eggyel.
