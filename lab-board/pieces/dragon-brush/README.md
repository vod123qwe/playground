# Dragon Brush

Rysujesz miękkim, wygładzonym pędzlem, a kreska okazuje się smokiem. Tuż za końcówką pędzla wyrastają płyty łusek z konturem, jaśniejszym czubkiem i plamistą fakturą. Po puszczeniu na końcu formuje się głowa w trzech czwartych profilu (rzeźba z pola odległości: łuk brwiowy, gadzie oko ze źrenicą-szczeliną, kolce zaczesane do tyłu, kryzy), a z początku kreski rysuje się ogon.

Kierunek wizualny: poważny, ilustracyjny smok (referencja Jarka z 23.11: czerwień, kość, szaroniebieski), opcjonalnie mroczny (Obsidian, Blood moon).

## Jak działa

- `engine.js` to cały silnik, `index.html` to chrome labu i style.
- Płaskie płótno z góry (three.js, kamera ortograficzna), tło z plamą światła, winietą i ziarnem, kontaktowy i miękki cień, poświata (mocniejsza na ciemnych paletach), cząsteczki: pył i popiół na jasnych, żar na ciemnych.
- Pędzel: kursor ustawia tylko cel, końcówka goni go na sprężynie krytycznie tłumionej za krótkim „sznurkiem”, po puszczeniu dociąga do kursora. Szybkość (albo nacisk pióra) lekko zmienia grubość.
- Łuski ciała i kolce grzbietu liczą się w vertex shaderze (oddech, wyrastanie, rozsypanie). Reakcja na kursor jest domyślnie wyłączona.
- Głowa: SDF zamieniony raz w siatkę (MarchingCubes), skóra to mozaika Voronoi 3D: drobne łuski na pysku, większe ku szyi, każda wypukła i oświetlona od strony światła, szczeliny ciemne albo żarzące się.

## Parametry adresu

`?thumb=1` gotowy smok, `?demo=1` smoki rysują się same, `?palette=obsidian` paleta, `?zoom=3&cx=..&cy=..` przybliżenie (do sprawdzania detali).
