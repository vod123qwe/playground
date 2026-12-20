// Zielnik: wymyślony sklep z roślinami. Dane i zdjęcia próbne do testu Twilla. Zdjęcia z Unsplash (licencja Unsplash), ładowane z ich serwera, nic nie jest zapisane na dysku.
// „Dziś” to 18 grudnia 2026. Ceny w złotych.
window.ZIELNIK = (() => {
  // [id pliku na Unsplash, opis (alt), autor]
  const photos = {
    sukulent: ['1621778764188-bf87fbb77c7b', 'Sukulent w brązowej donicy', 'ichbinjem'],
    sukulent2: ['1622599695405-7a0b9b01d5c0', 'Sukulent w ceramicznej donicy na drewnianym stole', 'artandsoil'],
    kaktus: ['1528475563668-e15742001b92', 'Zielony kaktus w doniczce', 'charlesdeluvio'],
    kaktus2: ['1528475241046-df4c983f31e9', 'Kaktus w czarnej donicy', 'charlesdeluvio'],
    kaktus3: ['1522283816429-a1430b600a20', 'Kaktus w zbliżeniu', 'dborisoff'],
    jadeit: ['1744025257663-3a40e4cb9900', 'Drzewko szczęścia w donicy', 'andrilliardbond'],
    biala: ['1621274220348-41dc235ff439', 'Roślina w białej ceramicznej donicy', 'tex450'],
    biala2: ['1603223610517-fdc6f21c114e', 'Zielona roślina w białej donicy', 'xoforoct'],
    niebieska: ['1586802978403-6406fb3ddfff', 'Roślina w biało-niebieskiej donicy', 'kelseybrownart'],
    sansewieria: ['1574800158612-0467d582e440', 'Sansewieria w czerni i bieli', 'jonathanhorst'],
    ficus: ['1762117862821-948e39c5469b', 'Pstrolistny kauczukowiec w terakotowej donicy', 'meizhilang'],
    glina: ['1610556955203-e10f27c3e25e', 'Roślina w glinianej donicy', 'mar_ziolkowska'],
    czarna: ['1591958911259-bee2173bdccc', 'Zielona roślina w czarnej donicy', 'fukayamamo'],
    czarna2: ['1620862387428-80a54ba5c75c', 'Osoba trzyma roślinę w czarnej donicy', '3tnik'],
    monstera: ['1775149723915-94270cef3d66', 'Pojedynczy liść monstery na białym tle', 'omikron'],
    monstera2: ['1599791641365-18738b8ffb25', 'Liść monstery z kroplami wody', 'fukayamamo'],
    blekit: ['1592659819139-7a2f3ca715bd', 'Roślina w niebieskiej donicy', 'fukayamamo'],
    polka: ['1759455032643-328e17e73626', 'Sukulenty na drewnianej półce', 'matheuskprot'],
    rekawice: ['1749112412574-c2b8a8346d5d', 'Rękawice ogrodowe i sekator', 'hanulia'],
    gliniane: ['1700607164784-a06fe3634d09', 'Stos glinianych donic', 'chowdaryr'],
    gliniane2: ['1561023746-d28084437c78', 'Szare zdjęcie glinianych donic', 'anniespratt'],
    sklep: ['1650519357225-4baedc017f78', 'Wnętrze sklepu pełne roślin', 'hangocthuy'],
    sklep2: ['1650518920989-878b781f35b2', 'Rośliny na półce w sklepie', 'hangocthuy'],
    balkon: ['1745063537934-e6bf484d72eb', 'Podlewanie roślin w donicach na balkonie', 'waleedbaloch86'],
    pnacze: ['1756315141955-e22170eddbd6', 'Pnącza epipremnum na betonowej ścianie', 'lhardeleon'],
    stol: ['1673349333857-7c65fd51033a', 'Mała roślina w donicy na stole', 'georgiadelotz'],
    stol2: ['1648657470112-39b0dd3f1a83', 'Roślina w doniczce na stole', 'johnnyboylee'],
    kwiaty: ['1682438772471-2c7c4b87f1fa', 'Roślina z żółtymi i białymi kwiatami w doniczce', 'granatlime'],
    paproc: ['1554393532-989e8d86eca2', 'Zielona paproć', 'sofiameli'],
    liscie: ['1617173944883-6ffbd35d584d', 'Zielone liście na białym tle', 'hayleymaxwell'],
    terakota: ['1774527587237-c96f3f16f85c', 'Terakotowe donice i rośliny na schodach', 'nadine_gern'],
    doniczki: ['1648819868455-1ad777e56618', 'Rośliny w doniczkach na drewnianej ławce', 'by_abigailkelly'],
    zbliz: ['1592170577795-db1ab2009688', 'Zielona roślina w niebieskim szklanym słoju', 'fukayamamo'],
    kosz: ['1590951013474-404156850a06', 'Zielona roślina w wiklinowym koszu', 'bklukaczewski']
  };

  const cats = [
    { id: 'rosliny', name: 'Rośliny doniczkowe', text: 'Od zielistki po monsterę, z opisem światła', photo: 'monstera', art: ['diamonds', 'sage'] },
    { id: 'sukulenty', name: 'Sukulenty i kaktusy', text: 'Mało wody, dużo charakteru', photo: 'sukulent', art: ['zigzag', 'sand'] },
    { id: 'donice', name: 'Donice i osłonki', text: 'Glina, ceramika, wiklina', photo: 'terakota', art: ['arrows', 'peach'] },
    { id: 'akcesoria', name: 'Ziemia i pielęgnacja', text: 'Konewki, ziemia, narzędzia', photo: 'rekawice', art: ['stripes', 'mint'] }
  ];

  const SIZES = { plant: [['S', '12 cm', 0], ['M', '17 cm', 30], ['L', '21 cm', 70]], pot: [['S', '14 cm', 0], ['M', '19 cm', 15], ['L', '24 cm', 35]] };
  const POTS = [{ id: 'terakota', name: 'Terakota', color: '#c4673f', add: 0 }, { id: 'biala', name: 'Biała ceramika', color: '#f1efe8', add: 20 }, { id: 'czarna', name: 'Czarna matowa', color: '#2b2b2b', add: 20 }];

  const CARE = {
    easy: [['Podlewanie', 'Raz w tygodniu, gdy wierzchnia warstwa ziemi jest sucha.'], ['Światło', 'Dobrze znosi półcień, unikaj ostrego słońca w południe.'], ['Temperatura', 'Od 16 do 26 stopni. Nie lubi przeciągów.'], ['Przesadzanie', 'Co dwa lata, wiosną, do donicy o 3 cm szerszej.']],
    hard: [['Podlewanie', 'Ziemia ma być stale lekko wilgotna, ale bez wody w podstawce.'], ['Światło', 'Jasne miejsce bez bezpośredniego słońca.'], ['Wilgotność', 'Lubi zraszanie liści. Postaw z dala od grzejnika.'], ['Przesadzanie', 'Co roku, wiosną, w świeże podłoże.']],
    sun: [['Podlewanie', 'Raz na dwa tygodnie, zimą raz w miesiącu.'], ['Światło', 'Najlepiej południowe okno.'], ['Temperatura', 'Zimą chłodniej, 10 do 15 stopni, ułatwia kwitnienie.'], ['Podłoże', 'Przepuszczalne, z piaskiem i keramzytem.']]
  };

  // p(id, kategoria, nazwa, opis łaciński lub krótki, cena, opcje)
  const p = (id, cat, name, sub, price, o = {}) => ({ id, cat, name, sub, price, old: null, light: null, pet: false, easy: false, isNew: false, stock: 12, rating: 4.7, n: 24, photos: [], sizes: null, pots: false, care: null, text: '', ...o });
  const products = [
    p('monstera', 'rosliny', 'Monstera dziurawa', 'Monstera deliciosa', 89, { light: 'półcień', easy: true, rating: 4.9, n: 132, photos: ['monstera', 'monstera2', 'balkon'], sizes: SIZES.plant, pots: true, care: CARE.easy, isNew: false, text: 'Duże, dziurkowane liście i szybki wzrost. Pewniak do salonu, który wybacza zapomniane podlewanie.' }),
    p('zamiokulkas', 'rosliny', 'Zamiokulkas zamiolistny', 'Zamioculcas zamiifolia', 79, { old: 99, omni: 95, light: 'cień', easy: true, rating: 4.8, n: 87, photos: ['biala2', 'biala'], sizes: SIZES.plant, pots: true, care: CARE.easy, text: 'Błyszczące liście i kłącza, które magazynują wodę. Znosi ciemny kąt i dłuższy wyjazd.' }),
    p('sansewieria', 'rosliny', 'Sansewieria Laurentii', 'Sansevieria trifasciata', 59, { light: 'cień', easy: true, rating: 4.9, n: 214, photos: ['sansewieria', 'biala2'], sizes: SIZES.plant, pots: true, care: CARE.easy, text: 'Sztywne, pasiaste liście. Oczyszcza powietrze w sypialni i prawie nie wymaga uwagi.' }),
    p('kauczukowiec', 'rosliny', 'Kauczukowiec pstrolistny', 'Ficus elastica Tineke', 119, { light: 'półcień', rating: 4.6, n: 41, photos: ['ficus', 'glina'], sizes: SIZES.plant, pots: true, care: CARE.hard, text: 'Kremowo-zielone liście i prosty pień. Potrzebuje jasnego miejsca, żeby zachować wzór.' }),
    p('epipremnum', 'rosliny', 'Epipremnum złociste', 'Epipremnum aureum', 45, { light: 'cień', easy: true, rating: 4.8, n: 301, photos: ['pnacze', 'zbliz'], sizes: SIZES.plant, pots: true, care: CARE.easy, text: 'Pnącze, które można postawić na półce albo zawiesić. Rośnie nawet przy sztucznym świetle.' }),
    p('nefrolepis', 'rosliny', 'Nefrolepis wyniosły', 'Paproć, Nephrolepis exaltata', 39, { light: 'półcień', pet: true, rating: 4.4, n: 58, photos: ['paproc'], sizes: SIZES.plant, pots: true, care: CARE.hard, text: 'Puszysta paproć, bezpieczna dla kotów i psów. Lubi wilgotne powietrze, więc łazienka jest dla niej idealna.' }),
    p('kalatea', 'rosliny', 'Kalatea Orbifolia', 'Goeppertia orbifolia', 99, { old: 129, omni: 125, light: 'półcień', pet: true, rating: 4.5, n: 36, photos: ['niebieska', 'blekit'], sizes: SIZES.plant, pots: true, care: CARE.hard, text: 'Okrągłe liście w srebrne pasy, które składają się na noc. Bezpieczna dla zwierząt.' }),
    p('skrzydlokwiat', 'rosliny', 'Skrzydłokwiat', 'Spathiphyllum', 69, { light: 'cień', easy: true, rating: 4.7, n: 173, photos: ['czarna2', 'stol'], sizes: SIZES.plant, pots: true, care: CARE.easy, isNew: true, text: 'Biały kwiat na tle ciemnych liści. Sam pokazuje, kiedy chce wody: opuszcza liście.' }),
    p('pilea', 'rosliny', 'Pilea peperomiowata', 'Pilea peperomioides', 35, { light: 'półcień', pet: true, easy: true, rating: 4.8, n: 96, photos: ['stol', 'stol2'], sizes: SIZES.plant, pots: true, care: CARE.easy, isNew: true, text: 'Okrągłe liście jak monety. Szybko robi młode roślinki, które można rozdać znajomym.' }),
    p('dracena', 'rosliny', 'Dracena obrzeżona', 'Dracaena marginata', 85, { light: 'półcień', easy: true, rating: 4.6, n: 64, photos: ['czarna', 'czarna2'], sizes: SIZES.plant, pots: true, care: CARE.easy, text: 'Smukły pień i wąskie liście z czerwoną obwódką. Dobrze wygląda w pustym narożniku.' }),
    p('zielistka', 'rosliny', 'Zielistka Sternberga', 'Chlorophytum comosum', 29, { light: 'półcień', pet: true, easy: true, rating: 4.9, n: 188, photos: ['kosz'], sizes: SIZES.plant, pots: true, care: CARE.easy, text: 'Klasyk z paskowanymi liśćmi, bezpieczny dla zwierząt. Najlepsza na początek.' }),
    p('fiolek', 'rosliny', 'Fiołek afrykański', 'Saintpaulia ionantha', 25, { light: 'półcień', pet: true, rating: 4.3, n: 22, stock: 0, photos: ['kwiaty'], care: CARE.hard, text: 'Kwitnie prawie cały rok. Podlewaj od spodu, żeby nie zamoczyć liści.' }),
    p('areka', 'rosliny', 'Palma areka', 'Dypsis lutescens', 129, { light: 'słońce', pet: true, rating: 4.5, n: 29, photos: ['doniczki'], sizes: SIZES.plant, pots: true, care: CARE.hard, text: 'Pierzaste liście i lekka sylwetka. Lubi jasne miejsce i bezpieczna jest dla zwierząt.' }),

    p('echeveria', 'sukulenty', 'Echeveria perłowa', 'Echeveria elegans', 29, { light: 'słońce', pet: true, easy: true, rating: 4.8, n: 142, photos: ['sukulent'], care: CARE.sun, text: 'Różyczka z niebieskoszarych liści. Mała, więc zmieści się na parapecie.' }),
    p('aloes', 'sukulenty', 'Aloes zwyczajny', 'Aloe vera', 35, { light: 'słońce', easy: true, rating: 4.7, n: 203, photos: ['sukulent2'], care: CARE.sun, text: 'Rośnie szybko, a żel z liści ukoi skórę po słońcu. Potrzebuje jasnego okna.' }),
    p('kaktus', 'sukulenty', 'Kaktus kulisty', 'Echinocactus', 22, { light: 'słońce', easy: true, rating: 4.6, n: 77, photos: ['kaktus'], care: CARE.sun, text: 'Okrągły i niewymagający. Podlewaj raz na dwa tygodnie, zimą prawie wcale.' }),
    p('mammillaria', 'sukulenty', 'Mammillaria mała', 'Mammillaria', 19, { light: 'słońce', pet: true, easy: true, rating: 4.7, n: 51, photos: ['kaktus3'], care: CARE.sun, isNew: true, text: 'Drobny kaktus z koroną kwiatów na wiosnę.' }),
    p('grubosz', 'sukulenty', 'Grubosz drzewiasty', 'Crassula ovata', 49, { old: 59, omni: 57, light: 'słońce', easy: true, rating: 4.8, n: 119, photos: ['jadeit'], care: CARE.sun, text: 'Drzewko szczęścia z grubymi liśćmi. Z czasem dorasta do drzewka bonsai.' }),
    p('haworsja', 'sukulenty', 'Haworsja pasiasta', 'Haworthiopsis attenuata', 27, { light: 'półcień', pet: true, easy: true, rating: 4.7, n: 83, photos: ['kaktus2'], care: CARE.sun, text: 'Biało paskowane liście i brak kolców. Dobrze znosi półcień, jak na sukulenta.' }),
    p('zestaw-sukulentow', 'sukulenty', 'Zestaw trzech sukulentów', 'Mix w glinianych doniczkach', 69, { light: 'słońce', pet: true, easy: true, rating: 4.9, n: 64, photos: ['polka'], care: CARE.sun, text: 'Trzy różne rośliny w doniczkach 8 cm, dobrane tak, żeby lubiły te same warunki. Prezent bez ryzyka.' }),

    p('donica-terakota', 'donice', 'Donica terakotowa', 'Wypalana glina, z otworem', 39, { rating: 4.8, n: 167, photos: ['terakota', 'gliniane'], sizes: SIZES.pot, text: 'Glina oddycha, więc korzenie nie gniją. Z otworem na wodę, podstawka w zestawie.' }),
    p('donica-biala', 'donice', 'Donica ceramiczna biała', 'Szkliwiona, matowa', 59, { rating: 4.7, n: 92, photos: ['biala', 'biala2'], sizes: SIZES.pot, text: 'Gładka, matowa i ciężka, więc nie przewróci się razem z dużą rośliną.' }),
    p('oslonka-wiklinowa', 'donice', 'Osłonka wiklinowa', 'Ręcznie pleciona', 49, { rating: 4.5, n: 38, photos: ['kosz'], sizes: SIZES.pot, text: 'Wkładasz w nią doniczkę z rośliną. Pasuje do jasnych wnętrz.' }),
    p('donica-czarna', 'donice', 'Donica czarna matowa', 'Beton lekki', 55, { rating: 4.6, n: 45, photos: ['czarna', 'czarna2'], sizes: SIZES.pot, isNew: true, text: 'Lekki beton o ciepłej fakturze. Dobrze wygląda z jasnymi liśćmi.' }),
    p('zestaw-donic', 'donice', 'Zestaw trzech glinianych donic', '10, 14 i 18 cm', 79, { old: 99, omni: 95, rating: 4.7, n: 71, photos: ['gliniane2'], text: 'Trzy rozmiary w jednym pudełku, do przesadzania małych roślin w ciągu roku.' }),
    p('donica-niebieska', 'donice', 'Donica glazurowana niebieska', 'Ręcznie malowana', 69, { rating: 4.8, n: 33, photos: ['blekit', 'niebieska'], sizes: SIZES.pot, text: 'Głęboki niebieski i drobne różnice w szkliwie, więc każda jest trochę inna.' }),

    p('konewka', 'akcesoria', 'Konewka z długim dziobem', 'Stal, 1,5 l', 59, { rating: 4.8, n: 112, photos: ['balkon'], text: 'Długi dziób sięga pod liście. Wlewasz wodę tam, gdzie trzeba, nie na meble.' }),
    p('rekawice', 'akcesoria', 'Rękawice i sekator', 'Zestaw ogrodnika', 79, { rating: 4.6, n: 27, photos: ['rekawice'], text: 'Skórzane rękawice i sekator ze stali. Do przycinania i przesadzania.' }),
    p('ziemia', 'akcesoria', 'Ziemia do sukulentów', '5 litrów', 19, { rating: 4.7, n: 88, art: ['diamonds', 'sand'], text: 'Przepuszczalna mieszanka z piaskiem i keramzytem. Do kaktusów i sukulentów.' }),
    p('nawoz', 'akcesoria', 'Nawóz organiczny', '500 ml', 24, { rating: 4.5, n: 54, art: ['zigzag', 'mint'], text: 'Naturalny nawóz w płynie. Dawkujesz co dwa tygodnie wiosną i latem.' }),
    p('spryskiwacz', 'akcesoria', 'Spryskiwacz mosiężny', '500 ml', 45, { rating: 4.4, n: 19, art: ['arrows', 'peach'], text: 'Drobna mgiełka dla paproci, kalatei i innych roślin, które lubią wilgoć.' }),
    p('narzedzia', 'akcesoria', 'Zestaw do przesadzania', 'Łopatka, grabki, szpikulec', 65, { old: 79, omni: 75, rating: 4.7, n: 31, photos: ['sklep2'], text: 'Trzy narzędzia z drewnianymi rączkami. Wszystko, czego potrzebujesz do przesadzania.' })
  ];

  // opinie wymyślone: tekst dobierany po numerze produktu
  const reviews = [
    { who: 'Ania', when: '2 tygodnie temu', stars: 5, text: 'Przyszła zapakowana tak, że żaden liść się nie złamał. Po tygodniu puściła nowy pęd.', color: 0 },
    { who: 'Marek', when: 'miesiąc temu', stars: 5, text: 'Dokładnie taka jak na zdjęciach. Karta pielęgnacji w paczce naprawdę się przydała.', color: 3 },
    { who: 'Kasia', when: '2 miesiące temu', stars: 4, text: 'Fajna roślina, trochę mniejsza, niż się spodziewałam. Dostawa kurierem w dwa dni.', color: 5 }
  ];

  // zamówienia na koncie (wymyślone)
  const orders = [
    { id: 'ZL-2041', date: '2026-12-16', items: [['Monstera dziurawa', 'M', 1], ['Donica terakotowa', 'M', 1]], total: 163.97, status: 'Przygotowujemy', delivery: 'Kurier, 21 grudnia', pay: 'BLIK' },
    { id: 'ZL-2013', date: '2026-12-02', items: [['Zestaw trzech sukulentów', '', 1], ['Ziemia do sukulentów', '', 2]], total: 107.0, status: 'W drodze', delivery: 'Paczkomat, Kraków Dębniki', pay: 'Karta' },
    { id: 'ZL-1987', date: '2026-11-14', items: [['Sansewieria Laurentii', 'L', 1]], total: 128.99, status: 'Zrealizowane', delivery: 'Kurier', pay: 'Przelew' },
    { id: 'ZL-1932', date: '2026-10-29', items: [['Epipremnum złociste', 'S', 2], ['Spryskiwacz mosiężny', '', 1]], total: 134.99, status: 'Zrealizowane', delivery: 'Odbiór w Zielniku', pay: 'Na miejscu' },
    { id: 'ZL-1880', date: '2026-10-03', items: [['Kaktus kulisty', '', 1]], total: 31.99, status: 'Anulowane', delivery: 'Kurier', pay: 'BLIK' }
  ];

  const cities = [
    { value: 'krakow', label: 'Kraków', desc: 'małopolskie' }, { value: 'warszawa', label: 'Warszawa', desc: 'mazowieckie' }, { value: 'wroclaw', label: 'Wrocław', desc: 'dolnośląskie' },
    { value: 'poznan', label: 'Poznań', desc: 'wielkopolskie' }, { value: 'gdansk', label: 'Gdańsk', desc: 'pomorskie' }, { value: 'lodz', label: 'Łódź', desc: 'łódzkie' },
    { value: 'katowice', label: 'Katowice', desc: 'śląskie' }, { value: 'lublin', label: 'Lublin', desc: 'lubelskie' }, { value: 'bialystok', label: 'Białystok', desc: 'podlaskie' },
    { value: 'szczecin', label: 'Szczecin', desc: 'zachodniopomorskie' }, { value: 'rzeszow', label: 'Rzeszów', desc: 'podkarpackie' }, { value: 'skawina', label: 'Skawina', desc: 'małopolskie' }
  ];

  return { photos, cats, products, reviews, orders, cities, POTS, FREE_SHIP: 149, MEMBER_OFF: 0.1 };
})();
