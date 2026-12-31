# Wing Dust

Motyl, który pod kursorem zamienia się w światełka. Szkic w labie, 31.12.2026: strona z panelem i kafel na tablicy, online od 1.01.2027. Pomysł z parasola w [Saltmere](https://threeui.com/saltmere): prawdziwa, bogata materia zamienia się w cyfrową postać z drobnych świateł, którą można poruszyć ręką.

**Co się dzieje:** od miejsca dotknięcia przez całego motyla idzie fala, łuski odrywają się i zamieniają w światełka (bursztynowe z pomarańczowych pól, niebieskie z czerni, białe z plamek). Trzymają kształt motyla, żyłki świecą mocniej, a ręka je rozgarnia i zakręca. Gdy ręka zejdzie, fala się cofa i każde światełko wraca na swoje miejsce jako łuska.

**Z bliska** (od 1,6 raza) zamienia się tylko to, co jest pod ręką, żeby dało się oglądać skrzydło.

**Sterowanie:** kółko przybliża do miejsca pod kursorem (do 9 razy), przeciąganie przesuwa widok, dwuklik przybliża i oddala. Na dotyku: jeden palec porusza światełka, dwa przesuwają i przybliżają. Klawisze: `+` `-` `0` widok, strzałki przesuwanie, `[` `]` wielkość pędzla.

**Panel (Customize):** Lights (kolor: Natural, Ice, Ember, Aurora; jasność, wielkość), Hand (pędzel, pchnięcie, wir, rozrzut), Turning (cały motyl albo tylko pod ręką, tempo, jak długo zostaje światłem). Ustawienia zostają w przeglądarce, Reset all wraca do początku. W oknie tablicy panel stoi w jego lewej kolumnie.

**Kafel:** 470 × 400 i podpis, nocne tło na cały kafel (`night: true` w `v2/index.html`). W spoczynku zdjęcie, po najechaniu w to samo miejsce wchodzi żywy szkic (`?thumb=1`) i dostaje mysz (`live.hand`); znika dopiero, gdy każde światełko wróci (`window.__still`). Po zmianie wyglądu motyla zrobić nowe zdjęcie (`tools/cover.mjs`, potem webp) i podbić `v` przy `wing-dust` w `v2/covers/covers.json` i w `COVERS`.

**Pliki**
- `../../shared/techniques/dissolve.js`: sam efekt, bez wiedzy o motylu. Dostaje punkty na powierzchni i funkcję, która mówi, jak ta powierzchnia jest teraz wygięta. Opis użycia na górze pliku. Zmiana w nim = podbić `?v=` w imporcie w `main.js`.
- `main.js`: motyl, noc, światło, cień, blask, ręka, panel.
- `tools/clean.py`: zdejmuje z widoku skanu uszkodzenia okazu (rysa, plama, kurz).
- `tools/prep.py`: robi z tego `color.webp` (kolory), `maps.png` (R obrys, G żyłki, B wysokość), `body.webp` (tułów).
- `tools/shots.mjs` (te same chwile klatka po klatce), `tools/check.mjs` (przypadki trudne), `tools/speed.mjs` (czas klatki).
- `tools/board.mjs` (kafel, okno szkicu i technika na tablicy, prawdziwą myszą), `tools/cover.mjs` (zdjęcie na kafel), `tools/loop.mjs` (klatki pętli techniki).
- `versions/1-paper`: pierwsza wersja, matowy pyłek na jasnym papierze.

**Źródło motyla:** [Common Tiger, Salatura genutia](https://sketchfab.com/3d-models/ea300256d9dc460b871dee878080fe7c), ffish.asia / floraZia.com, CC0. Użyty jest widok tego skanu z góry; siatka skrzydeł, tułów, futerko i czułki są moje. Łuski, włókna i połysk liczy strona, na zdjęciu ich nie widać. Dorysowanie detalu modelem obrazów sprawdzone i odrzucone: rysował własne łuski, które nie zgadzały się z tymi, które odlatują.

**Adresy:** `?side=256` (mniej światełek), `?hold` (klatki ręcznie, do testów), `?motion` (ruch mimo ograniczenia w systemie), `?thumb=1` (kafel), `?demo=1` (własna ręka, dla techniki), `?bare` (bez przycisków).

**Ograniczenia:** spód skrzydeł nie ma osobnych kolorów. Nie sprawdzone na prawdziwym telefonie.
