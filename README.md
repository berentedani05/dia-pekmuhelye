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
| Beállítások | Értesítési e-mail, legkorábbi átvétel (hány nap múlva), rendelésfogadás be/ki. |
| Sütési lista | Naponta, termékenként hány darab kell (a lemondottak nélkül). |

A képletek a táblázatban vannak, mert a magyar területi beállítás miatt a szkriptből beírt képletek hibásak lennének:

- **Sütési lista!A1:**
  `=IFERROR(QUERY(FILTER('Tételek'!B2:D;'Tételek'!B2:B>=TODAY();'Tételek'!E2:E<>"Lemondva");"select Col1, Col2, sum(Col3) group by Col1, Col2 order by Col1, Col2 label Col1 'Nap', Col2 'Termék', sum(Col3) 'Darab'";0);"Nincs közelgő rendelés")`
- **Tételek!E2:**
  `=ARRAYFORMULA(IF(A2:A="";"";IFERROR(VLOOKUP(A2:A;'Rendelések'!B:J;9;0);"")))`
