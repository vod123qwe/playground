# Flight Card

Jedna karta lotu (Flight 412, Warszawa → Lizbona), która przeżywa cały dzień podróży. Styl minimalny jak bloki na Bencho: biała karta bez cienia na jasnym tle, jeden akcent (bursztynowy przy opóźnieniu). Powstała 04.12.2026 z inspiracji: Expanding Card Transitions i Morphing UI Controls (recent.design), Agent Status Component (pigułka statusu), Polarsteps i FocusFlight (łuk trasy z samolotem, czas do lądowania), Klook i Qantas (jeden najważniejszy fakt na moment).

## Stany

Karta nigdy nie jest podmieniana: kody lotnisk i łuk trasy zostają, reszta się przestawia. Każdy moment ma jednego bohatera.

1. **Upcoming:** „Departs in 2 h 30 min”, terminal i miejsce. Samolot czeka przy WAW.
2. **Boarding:** bramka B23, odliczanie do zamknięcia wejścia, potem „Gate closed”. Kropka statusu pulsuje.
3. **In the air:** „Lands in 2:10” cyframi mono, nad którym krajem jest samolot, godzina lądowania czasu lizbońskiego. Łuk wypełnia się, samolot jedzie po nim.
4. **Landed:** taśma bagażowa 7, bramka 41, odliczanie do bagaży.
5. **Arrived:** karta zwija się do samej trasy (część z bohaterem znika płynnie).

**Odcinek karty pokładowej:** pod kartą, za perforacją z półokrągłymi wycięciami, wisi granatowy odcinek z białym kodem do skanowania, żółtą etykietą, miejscem i grupą. Kod jest potrzebny od odprawy do bramki: w Upcoming pokazuje „Boards 09:00”, w Boarding „Show it at gate B23” i po kodzie przesuwa się linia skanera. W chwili zamknięcia bramki (jesteś już na pokładzie) odcinek zdziera się jak papier: staje się w 3D siatką cząstek (three.js) o sztywności papieru, z własnym wyglądem odcinka; bez świateł 3D, cieniowanie liczone ręcznie tak, że płaska kartka ma dokładnie kolor ze strony (nie ma przeskoku tonu), a ciemnieją tylko zagięcia. Ręka odciąga róg w dół i do siebie, rozdarcie biegnie wzdłuż perforacji, płat się wygina, a potem spada jak kartka: opór powietrza działa na każdy kawałek zależnie od nachylenia, więc kartka ślizga się w bok i przechyla. Mapa wysuwa się dopiero po oderwaniu.

**Zerwij sam:** przy boardingu chwyć odcinek w dowolnym miejscu i ciągnij. Odcinek zachowuje się jak sztywny kupon, nie jak guma: nie da się go odciągnąć dalej, niż pozwala jego długość od mostków perforacji, które jeszcze trzymają (do tego momentu zagina się do ciebie). Pociągnięty mocniej (ok. 14 px ponad zasięg) puszcza mostek po mostku od końca bliższego chwytu, tym szybciej, im mocniej ciągniesz; ciągnięty wzdłuż linii odrywa się jak przy zdzieraniu, front idzie za ręką. Wiszący odcinek trzyma swoją długość (każdy punkt nie dalej od ręki i mostków niż w płaskiej kartce), więc się nie rozciąga. Puszczony przed 40% wraca na miejsce; dalej odrywa się i spada z rozpędem ręki, a karta pokazuje „On board · seat 14A” i nie przyczepia odcinka, dopóki nie cofniesz się przed boarding. Gdy 3D nie zdąży się wczytać, odcinek spada w prostszej wersji z pasków.

**Mapa lotu:** od startu do lądowania pod kartą wysuwa się niska (130 px) statyczna mapa: spokojny podkład (ląd, woda, granice, nazwy krajów) wyrenderowany raz z kafelków OpenFreeMap we własnym stylu (`map-light.webp`, `map-dark.webp`), na nim w SVG trasa po kole wielkim WAW–LIS w tej samej projekcji (`map-route.json`), przeleciana część w kolorze, lotniska i żółty samolot z zaokrąglonym nosem. W karcie mapa jest przybliżona (×2,4) i jedzie za samolotem, więc widać, nad czym lecimy; nie jest klikalna. Biały przycisk w rogu (bez cienia i efektu hover) otwiera pełny ekran z całą trasą, wyrastający z mapy w karcie (Esc lub krzyżyk zamyka).

**Dźwięk zrywania:** syntezowany w przeglądarce, bez plików, model „tik po dziurce”: perforacja ma dziurkę co 8 px, widoczną na szwie jako rząd półkolistych dziurek na dole karty i na górze odcinka (ok. 45), a każda, przez którą przejdzie front rozdarcia, daje osobne suche tyknięcie (4–8 ms szumu w paśmie 1,5–2,4 kHz z miękkim początkiem plus głuche stuknięcie tektury ok. 650–850 Hz), rozłożone w czasie klatki i z lekką losowością. Ciągniesz powoli: tik… tik… tik; szybko: trrrt. Pod spodem ledwie słyszalny szmer papieru. Gdy odcinek się oderwie, dźwięk po prostu się kończy, bez odgłosu spadania. Całość ciepła i stłumiona, w stylu dźwięków Bencho: filtr 3,4 kHz i łagodny kompresor, cicho. Źródło modelu: perforacja brzmi jak regularne tik-tik pękających mostków między dziurkami (Morphic, prace o syntezie darcia papieru MIG 2015, SCA 2016). Panel: Sound.

**Samolot na mapie:** granatowe kółko z białą obwódką i żółtą ikoną samolotu (Material Icons „flight”, Apache 2.0), obrócone w kierunku lotu; ta sama zwarta ikona na łuku u góry karty. Przeleciana trasa ma białą obwódkę, dalsza część to kropki płynące w stronę Lizbony.

**Szufladka po przylocie:** w stanie Landed, gdy bagaże są na taśmie, spod karty wysuwa się niska granatowa warstwa (biała karta z zaokrąglonymi rogami leży na niej) z jedną akcją „Find transport”, bez wypełnień. Zostaje też w Arrived. Przy zwijaniu karty granatowa część rusza szybciej (0,42 s), a biała wolniej (0,95 s), jak dwie szuflady. Chowa się pod kartę i jest przycięta tylko od góry, na linii ukrytej pod białą kartą, więc nie mignie nad kartą ani przy jej górnych narożnikach.

**Koniec podróży:** w Arrived, chwilę po tym, jak zacznie się zwijać część z bohaterem, w karcie pod trasą otwiera się baner 72 px ze zdjęciem Lizbony pod jednolitą ciemną nakładką, z jednym napisem po lewej: „Your trip to Lisbon ›”. Na hover zdjęcie lekko się przybliża, a strzałka przesuwa. Zdjęcie: João Reguengos, Unsplash (licencja Unsplash), przycięte do pasa 800 × 206 (`lisbon.webp`, 35 KB).

**Kolor:** jeden zestaw kolorów (domyślnie granat z żółtym w duchu tanich linii, bez nazwy i logo; w panelu też Blue, Coral, Green, Violet, Ink) na łuku trasy, samolocie, osiągniętych lotniskach, kropce statusu na żywo, osi dnia i etykiecie „Boarding pass”. Bursztyn zostaje tylko dla opóźnienia.

**Delayed** (przełącznik): przesuwa cały dzień o opóźnienie (domyślnie 45 min). Przed odlotem pigułka „Delayed 45 min” na bursztynowo, przy godzinach stara przekreślona i nowa obok.

## Ruch

- Nowy moment: stary blok odpływa w górę z rozmyciem, nowy wjeżdża od dołu.
- Pigułka statusu: słowa przewijają się, szerokość jedzie na sprężynie.
- Cyfry przewijają się pojedynczo; gdy zmieniają się szybciej, niż zdążą się przewinąć (szybkie przeciąganie), po prostu się podmieniają.
- Klik w oś: „teraz” dojeżdża do miejsca z wyhamowaniem, a karta po drodze przechodzi przez każdy moment. Przeciąganie idzie za ręką.
- Samolot nie skacze: goni prawdziwą pozycję na łuku, linia wypełnia się za nim.
- Karta stoi sama na środku sceny i zostaje wycentrowana, gdy rośnie i maleje (odcinek, mapa, szufladka, zwijanie): wysokości zmieniają się płynnie, więc środek też jedzie płynnie.

## Na środku: następny krok

Pod kartą jest tylko jeden przycisk „Next …” z nazwą kolejnego kroku (Boarding, Gate closes, Take-off, Landing, Bags, Arrived). Kliknięcie płynnie przewija dzień do tego kroku; lot (z Take-off do Landing) to jeden ciągły ruch, ok. 3,4 s: samolot rozpędza się, leci równo i dolatuje, bez zatrzymania w połowie; po Arrived przycisk zmienia się w „Start again” i wraca do rana. Gdy przy boardingu odcinek da się zerwać ręką, nad przyciskiem pojawia się podpowiedź „Pull the boarding pass to tear it off”, a na odcinku animowany „palec” wciska go i ciągnie w dół, a odcinek lekko ugina się przy wolnym rogu. Pętla trwa, dopóki nie chwycisz odcinka.

## Oś dnia (w panelu)

W panelu Customize, w pierwszej, domyślnie otwartej grupie Day, razem z przełącznikiem Delayed i „Play” całego dnia: „teraz” jako ciemna pigułka z godziną do przeciągania (też strzałki, Shift = 30 min, Home i End). Kropki Boarding, Take-off, Landing, Arrived. Oś jest podzielona na odcinki według etapów, nie liniowo w czasie, żeby krótki boarding miał miejsce.

## Panel

Customize: Day (oś dnia, Delayed, „Play” całego dnia), Flight (opóźnienie, nazwa kraju), Colour, Sound, Motion (tempo, rozmycie między momentami, przewijanie cyfr). Ustawienia w przeglądarce (`lab.flight-card.v1`).

## Tablica labu

- `?thumb=1`: karta przy boardingu z odcinkiem, bez osi; `&clear=1` bez tła (z tego jest okładka, `still.mjs` z `CLEAR=1`).
- `?demo=1`: od tego samego momentu karta sama gra dzień w pętli; na tablicy to żywy podgląd na hover (`live.demo` w `v2/covers/covers.json`).
