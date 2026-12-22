# Depth Map

Efekt talerzy z Lampki jako eksponat: płaskie zdjęcie i jego szara mapa głębi. Jedna zasada: **wysokość = szarość × głębokość** (czerń 0 leży na dnie, biel 255 stoi najwyżej).

- **Read:** wskazany punkt pokazuje szarość na mapie, słupek wysokości i miejsce na skali; niebieska linia łączy wszystko, co ma tę samą szarość. Można też wskazać szarość na samej skali.
- **Cut:** przekrój zawsze zwrócony do patrzącego, wypełniony tą samą skalą. Przeciągnij danie.
- **Paint:** szarość wybiera się na skali, maluje po daniu albo po mapie. Cofanie: przycisk albo Ctrl+Z (12 kroków).
- **Uchwyt nad skalą** ciągnie głębokość (0-160%). **Flat / Raised** kładzie i podnosi danie.
- **Customize:** kontrast, bity (2-256 odcieni), rozmycie, odwrócenie, światło, powierzchnia (zdjęcie, szarość, kolumny: jeden piksel = jeden słupek), pędzel.

**Własne zdjęcie** (Add photo, przeciągnięcie pliku albo wklejenie): zdjęcie najpierw leży płasko, a gdy mapa jest gotowa, unosi się. Mapę liczy w przeglądarce Depth Anything V2 Small (Apache 2.0) przez Transformers.js 4.3.2: z kartą graficzną wersja q4f16 (19 MB), bez niej q8 (27 MB), do tego ok. 5 MB silnika, pobierane raz przy pierwszym zdjęciu. Zdjęcie nie opuszcza urządzenia i znika po odświeżeniu strony. „Choose a grey map” podmienia mapę pod własnym zdjęciem, a przy daniu stawia samą mapę.

**Pliki:** `relief.js` (mapa w pamięci, siatki, shadery, przekrój, trafienie promieniem), `main.js` (ręka, kadr, panel), `own.js` (własne pliki), `depth-worker.js` (model głębi w osobnym wątku), `assets/<danie>.webp` + `<danie>-d.webp` (mapa 512 px, bezstratna).

**Adresy:** `?dish=Pierogi`, `?thumb` (kadr okładki, z `&clear` bez tła), `?demo` (pętla 6,4 s), `?tech` (okno Techniques), `?cpu` (model głębi bez karty graficznej, do testów).

**Ograniczenia:** model zgaduje głębię z jednego zdjęcia: płaska kartka albo faktura potrafi wyjść jako pochyłość, a skala jest względna (najbliższe = biel, najdalsze = czerń). jedno zdjęcie z góry nie widzi boków, więc strome ściany rozciągają piksele. Przy wczytaniu mapa jest lekko wygładzana (schodki 8-bitowe i brzeg naczynia), więc odczyt może różnić się od pliku o 1-2 odcienie, a przy samym brzegu więcej.
