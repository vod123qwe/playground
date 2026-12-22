# Depth Map

Efekt talerzy z Lampki jako eksponat: płaskie zdjęcie i jego szara mapa głębi. Jedna zasada: **wysokość = szarość × głębokość** (czerń 0 leży na dnie, biel 255 stoi najwyżej).

- **Read:** wskazany punkt pokazuje szarość na mapie, słupek wysokości i miejsce na skali; niebieska linia łączy wszystko, co ma tę samą szarość. Można też wskazać szarość na samej skali.
- **Cut:** przekrój zawsze zwrócony do patrzącego, wypełniony tą samą skalą. Przeciągnij danie.
- **Paint:** szarość wybiera się na skali, maluje po daniu albo po mapie. Cofanie: przycisk albo Ctrl+Z (12 kroków).
- **Uchwyt nad skalą** ciągnie głębokość (0-160%). **Flat / Raised** kładzie i podnosi danie.
- **Customize:** kontrast, bity (2-256 odcieni), rozmycie, odwrócenie, światło, powierzchnia (zdjęcie, szarość, kolumny: jeden piksel = jeden słupek), pędzel.

**Pliki:** `relief.js` (mapa w pamięci, siatki, shadery, przekrój, trafienie promieniem), `main.js` (ręka, kadr, panel), `assets/<danie>.webp` + `<danie>-d.webp` (mapa 512 px, bezstratna).

**Adresy:** `?dish=Pierogi`, `?thumb` (kadr okładki, z `&clear` bez tła), `?demo` (pętla 6,4 s), `?tech` (okno Techniques).

**Ograniczenia:** jedno zdjęcie z góry nie widzi boków, więc strome ściany rozciągają piksele. Przy wczytaniu mapa jest lekko wygładzana (schodki 8-bitowe i brzeg naczynia), więc odczyt może różnić się od pliku o 1-2 odcienie, a przy samym brzegu więcej.
