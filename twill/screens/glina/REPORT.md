# Glina: Twill w użyciu (koncept landing page)

Strona: http://localhost:8894/screens/glina/ · plik `screens/glina/index.html` · zrzuty `screens/glina/shots/` (`desktop-1440.png`, `desktop-1440-fold.png`, `mobile-390.png`, `mobile-390-fold.png`).
Marka, ceny, opinie i miejsca są wymyślone. Zdjęcia to `DSC.mediaItems(12)` (lokalne wzory), alt nadpisany rolą zdjęcia w koncepcie.
Źródła API: komentarze `// o:` i definicje `def({...})` w `js/*.js` (to z nich powstaje storybook).

Sprawdzone: render 1440 i 390 w headless Edge (wszystkie sekcje są na zrzucie), konsola bez błędów i wyjątków na obu szerokościach, brak poziomego przewijania strony, 1 × h1, wszystkie `<img>` z altem, kontrast tekstu muted na tle strony (#6b6965 na #f3f2f2, ok. 4,9:1). Po testach nie został żaden proces Edge.
Niesprawdzone: interakcje ręczne (filtr sklepu, akordeon, newsletter, przeciąganie Showcase), shader Drift na prawdziwym GPU, tryb ciemny, większy tekst (data-type), czytnik ekranu.

## 1. Inwentarz

| Sekcja | Komponenty i warianty |
|---|---|
| Nagłówek | Site header `classic`, `search: 'none'`, `cart: { badge: 2 }`, 4 linki-kotwice |
| Hero | Hero `collage`: eyebrow, tytuł z `inline` zdjęciem (`at: 0`), 3 zdjęcia, `sticker`, `meta` w 4 rogach, 2 akcje |
| Prosto z pieca | Heading `xl` + Link · Showcase `row`, `motion: 'drift'`, podpisy, licznik |
| Pracownia | Media effect `ripple`, `3:4` · Heading `xl` · Check list · Link · akapity (klasy `t-body`) |
| Warsztaty | Heading `xl` · 3 × Plan card (`default`, `featured`, `default`; badge, cena z `period`, features, note) · Heading `md` · Accordion `single` |
| Małe serie | Heading `xl` + Link · Product grid z filtrem (Segmented) · Product card `minimal`: badge, wish, `add: 'button'`, stara cena z omnibus |
| Liczby i opinie | `DSC.roll` (Rolling number) na własnych spanach · 3 × Card `outlined` z Rating w `meta` · Heading `sm` · Name list `marquee`, `separator: 'star'` |
| Zamknięcie | Banner `promo`, `tone: 'fabric'`, `palette: 'peach'` · Hero `type`, `align: 'center'`, `size: 'lg'`, `level: 2` jako końcowe CTA · Toast po „Kup bon” |
| Stopka | Site footer `bold`: tagline, newsletter, 3 kolumny, social, legal, wielki znak „Glina” |

## 2. Tarcie (API i dokumentacja)

1. **Szablon nie działa z landingiem.** `starter/index.html` nie ładuje `js/media.js`, a tam są `DSC.image`, `DSC.mediaItems`, `DSC.rating` (media.js:166). Bez niego Hero, Showcase, Product card i Plan card padają przy pierwszym zdjęciu. Storybook (`index.html:48`) go ładuje, starter nie.
2. **Brak `// o:` dla rdzenia.** Button, Card, Link, Badge, Accordion, Avatar, Heading nie mają komentarza `// o:` (components.js, flow.js:56 ma opis prozą). Propsy Card (`elev`, `media`, `meta`, `action`, `price`, `button`) wyczytałem z kodu (components.js:1183). To, że `meta` przyjmuje węzeł (Rating), nigdzie nie jest napisane.
3. **`// o:` rozjechane z kodem:**
   - Showcase (showcase.js:15): `arrangement: 'row' | 'flow' | 'strip'`, a kod i storybook mają też `cascade` (showcase.js:11, 145).
   - Site footer (footer.js:14): `classic | bold | visual`, a kod przyjmuje też `inset` (footer.js:18, 76).
   - Site header (site.js:147): `classic | centered | hero`, a kod ma `minimal` i `menu: 'panel'` (site.js:151). Domyślna marka to `'Zielnik'`, więc zapomniany `brand` pokazuje cudzą nazwę.
   - Product grid (product.js:111): `columns` ustawia `--pg-cols`, którego żaden CSS nie czyta. Prop nic nie robi.
4. **Heading `xl` = h1.** flow.js:58 mapuje `xl → h1`. Na landingu każdy tytuł sekcji robi się drugim h1, trzeba pamiętać o `level: 2`. Do tego największy Heading to 28 px (skala aplikacji, guide w flow.js:89), więc tytuły sekcji wyglądają skromnie przy Hero z napisem ~140 px.
5. **Hero `at`** (landing.js:16) „po którym słowie” nie mówi, że liczy od 0, a domyślne 1 stawia zdjęcie po drugim słowie.
6. **Plan group** (plan.js:26) zawsze dokłada przełącznik Miesięcznie/Rocznie. Do warsztatów (cena za osobę) został sam Plan card, bez rzędu kart.
7. **`mediaItems` alt** opisuje wzór („Koralowe pasy ze strzałkami”). Każde użycie w koncepcie wymaga nadpisania altu, inaczej czytnik czyta opis placeholdera.

## 3. Luki (co zbudowałem sam)

Cały mój CSS to 19 reguł w `<style>` strony, tylko na tokenach (poza jednym breakpointem 800 px). Każda pozycja ma znacznik L w pliku.

| # | Co napisałem | Czego brakuje w DS |
|---|---|---|
| L1 | `.gl-in { max-width: calc(var(--size-site) + var(--space-8) * 2); padding-inline: var(--space-8) }` | Komponent/klasa **Container** z tym samym marginesem co Site header i footer (dziś każdy ma inny, patrz Wizualne 4) |
| L2 | `.gl-sec { padding-block: var(--space-13) }`, `.gl-sec--tint { background: var(--c-surface-sunken) }` | **Section** z rytmem (token odstępu sekcji) i tonem tła (default, tint, inverse) |
| L3 | `.gl-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--size-pop-col) * .9)), 1fr)) }` | Rząd kart (**Grid** albo `Plan group` bez przełącznika okresu) |
| L4 | `.gl-split` dwie kolumny, na wąskim jedna | Sekcja **Media + text** (zdjęcie i tekst, odwracalna strona) |
| L5 | `.gl-p` (kolor muted, miara 60ch) na klasach `t-body` / `t-subhead` | **Text / Prose**: ton, miara, odstęp akapitów. Dziś treść akordeonu też jest gołym `<p>` |
| L6 | `.gl-stats`, `.gl-stat` + `DSC.roll` + własny IntersectionObserver | **Stat** (liczba z Rolling number przy wjeździe, etykieta) i rząd statystyk |
| L7 | Opinie jako Card: autor w `title`, cytat w `text`, Rating w `meta`, nadpisany rozmiar `.ds-card__text` | **Testimonial / Quote** (cytat, autor, rola, ocena, avatar) |
| L8 | `@media (max-width: 800px)` | Tokeny breakpointów |
| L9 | `.gl-hero-host { container-type: inline-size }` nad Hero | Hero sam powinien składać się na telefonie (patrz Wizualne 1) |
| – | Adres pracowni wpisany jako link w kolumnie stopki | Slot kontaktu/adresu w Site footer |

## 4. Problemy wizualne (ze zrzutów)

1. **Hero collage nie składa się na telefonie bez pomocy.** `.ds-hero` ma `container-type` na sobie (ds.css:2224), a `@container (max-width: 640px)` (ds.css:2305) pyta przodka. Bez L9 przy 390 px kolumny mają 99 px i 219 px (zmierzone). Z L9 się składa, ale wtedy **tytuł h1 ląduje pod opisem i przyciskami** (kolumna z naklejką idzie pierwsza), a pod tytułem zostaje ok. 400 px kolażu z pustym polem.
2. **Hero `type` jako CTA ma 768 px wysokości** (`--hero-h`, brak propa): pod przyciskami ok. 300 px pustego tła na 1440.
3. **Znak „Glina” w stopce Bold jest ucięty na 1440** (ostatnie „a”): pole 1236 px, słowo 1309 px, `overflow: hidden`. Na 390 mieści się. Podejrzewam pomiar przed wczytaniem fontu (Hero ma `D.onFonts(fit)`, stopka nie).
4. **Stopka nie trzyma kolumny strony:** treść stopki zaczyna się 24 px dalej niż logo w nagłówku (97 px vs 73 px na 1440).
5. **Showcase Drift:** dolna linia podpisu aktywnej karty jest przycięta (scena ma `overflow: clip`, karta się unosi).
6. **Sklep na 390 px: jedna kolumna**, 8 produktów to 5 250 px przewijania. Kafel ma minimum ok. 198 px, a `columns` nie działa.
7. **Heading z linkiem na 390 px:** „Małe serie” i link stoją obok siebie, opis ściska się do wąskiej kolumny (zawijanie liczy tylko tytuł, ds.css:1027).
8. **Name list marquee:** przycisk pauzy leży na napisach (1440).
9. **Rytm:** tytuły sekcji 28 px przy Hero ~140 px dają skok bez stopnia pośredniego; podpis w rogu Hero „Warsztaty · Sklep · Pracownia” łamie się w dwie linie.
10. Drobne: karty opinii `flat` zlewały się z tłem strony (przeszedłem na `outlined`); Banner `fabric` na 1440 jest niski jak pasek, mało „zamykający”.
11. Środowisko, nie DS: serwer dokleja nakładkę komentarzy (pływający przycisk „Komentarze” w prawym dolnym rogu, widać go na zrzutach).

## 5. Top 5 rekomendacji

1. **Naprawić starter i zsynchronizować `// o:` z kodem.** Dodać `media.js` do `starter/index.html`, uzupełnić `cascade`, `inset`, `minimal`, `menu`, usunąć albo podpiąć `columns`, dopisać `// o:` dla Button, Card, Link, Badge, Accordion, Heading. Najlepiej test, który porównuje `// o:` z propsami w `def()`.
2. **Container + Section jako część systemu.** Jeden token marginesu strony wspólny dla Site header, Site footer i treści, token odstępu sekcji, ton tła sekcji. Usuwa L1, L2 i rozjazd stopki o 24 px.
3. **Hero responsywny naprawdę.** Container query na wewnętrznej warstwie (nie na samym `.ds-hero`), na wąskim tytuł przed opisem i akcjami, prop wysokości (`height: 'auto' | 'screen'`), żeby `type` dało się użyć jako sekcji CTA. Przy okazji: pomiar znaku w stopce po fontach i podpis Showcase bez przycięcia.
4. **Klocki treści landingu:** Stat, Testimonial, Media + text oraz rozmiar Heading „display” (albo `size: '2xl'`) z domyślnym h2.
5. **Siatki kart:** działające `columns` w Product grid i 2 kolumny na telefonie, Plan cards w rzędzie bez przełącznika okresu (`planGroup({ period: false })`).
