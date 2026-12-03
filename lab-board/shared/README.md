# Lab UI · wspólne kontrolki paneli

Jeden styl suwaków, pól wartości i ustawień dla wszystkich kafli labu (na razie Glass Button i Furniture Configurator). Podgląd na żywo: `shared/ui-kit.html`.

**Podpięcie:** `<link rel="stylesheet" href="../../shared/lab-ui.css">`, `<script src="../../shared/lab-ui.js"></script>`, klasa `lab-ui` (albo `lab-ui dark`) na panelu, `--ui-pad` = boczny padding panelu (linie między grupami idą wtedy od krawędzi do krawędzi).

**Buildery (`LabUI`):** `group(panel, title, { open, key })`, `slider(parent, { label, min, max, step, unit, value, def, format, onInput, onChange })`, `seg(...)`, `check(...)`, `color(...)`, `swatches(parent, { label, options: [{ v, name, paint(canvas) | css }], value, onChange })` (okrągłe próbki materiału 40 px, na dotyku 48 px, wybrana z obwódką, strzałki przełączają; `repaint()` gdy tekstura się wczyta). Każdy zwraca `{ row, set, get }`; suwak też `input` i `setDef(v)` (znacznik i podwójne kliknięcie idą za wybranym wariantem).

**Suwak:** tor 4 px, wypełnienie w kolorze tuszu, biała kulka 18 px z obrysem 1 px; najechanie: 5 px halo; wciśnięcie: kulka rośnie o 18% i otwiera się miękkie halo 9 px (0,2 s z lekkim dociągnięciem, powrót 0,42 s). Klikalny cały pas 24 px (WCAG 2.2, 2.5.8); na dotyku 44 px i kulka 26 px. Znacznik 2 × 10 px w miejscu wartości domyślnej (znika, gdy wartość na nim stoi).

**Zachowanie:** klawiatura natywnego suwaka (strzałki, Page Up/Down, Home/End); liczbę po prawej można kliknąć i wpisać (Enter, Esc, ↑ ↓, Shift × 10); przeciągnięcie etykiety zmienia wartość (cały zakres ≈ 240 px, Alt: dokładniej; na dotyku wyłączone, żeby nie blokować przewijania); podwójne kliknięcie wraca do wartości domyślnej; czytniki ekranu słyszą wartość z jednostką (aria-valuetext); ograniczony ruch wyłącza animacje.

**Źródła:** NN/g (reguły suwaków), Smashing Magazine (idealny suwak), WAI-ARIA APG (wzorzec slider), WCAG 2.2 2.5.8 (rozmiar celu), Material 3 (grubszy tor, 2024), Figma/Blender (przeciąganie etykiety, domyślna wartość).

**Pasek wariantów (`LabUI.variants`)** — jeden dla wszystkich kafli, które mają warianty (Glass Button, Furniture Configurator, Like Button): biała pigułka ‹ Nazwa › na dole na środku (`.vars`, styl `.lab-vars` w lab-ui.css, `.dark` na ciemnej stronie). Strzałki przełączają; pigułkę można złapać i przeciągnąć: idzie za palcem z oporem (gumka), po puszczeniu sprężyście wraca, przeciągnięcie dalej niż 44 px przełącza (w lewo następny, w prawo poprzedni), nazwa wjeżdża z kierunku ruchu. `LabUI.variants(pill, { prev, next, name, onStep: d => … })`; bez `name`, gdy `onStep` sam animuje nazwę. Nowy kafel z wariantami = ten pasek, nie własna kopia. Opcje w menu mają lekki hover: nazwa przesuwa się o 3 px w prawo (bez ruchu przy ograniczonym ruchu w systemie).

**Wersja w odwołaniach:** kafle ładują `lab-ui.js?v=N` i `lab-ui.css?v=N`; po zmianie wspólnych plików podbij N we wszystkich kaflach, inaczej przeglądarka pokaże starą wersję z pamięci.

**Krój labu (05.10.2026, decyzja Jarka):** SF Pro na urządzeniach Apple, Geist wszędzie indziej. Zmienna `--lab-font` w lab-ui.css (`-apple-system, BlinkMacSystemFont, "Geist", system-ui, sans-serif`); kafel ładuje Geist z Google Fonts (`family=Geist:wght@400..700`) i w CSS używa `var(--lab-font)`, a w canvasie i szablonach JS tego samego stosu wprost. Gry w pikselowym stylu (Gazeciarz) zostają przy swoim kroju.

**Swipe (2026-10-20):** krok to przeciągnięcie dalej niż próg (44 px) albo szybkie machnięcie (ponad 18 px przy ponad ok. 0,45 px/ms w ostatnich 90 ms); swipe dwoma palcami na touchpadzie (zdarzenia `wheel` w poziomie) przesuwa pigułkę za palcami i robi jeden krok na gest, rozpęd touchpada nie przeskakuje dalej (gest kończy się po 180 ms ciszy). Wcześniej touchpad nie działał wcale, a krótkie machnięcie nie łapało progu.

**Menu wariantów (2026-10-05):** pasek wariantów ma teraz trzy drogi: strzałki, przeciągnięcie i kliknięcie w nazwę. Kliknięcie otwiera menu wszystkich wariantów, które wyrasta z samej pigułki: jeden biały kształt rośnie w górę (clip-path od obrysu pigułki do panelu z rogami 22 px, 0,52 s ze sprężystym dociągnięciem), opcje wjeżdżają od dołu jedna po drugiej, obecna ma znaczek. Wybór, Esc albo kliknięcie obok zwija panel z powrotem w pigułkę. Klawiatura: Enter lub spacja na nazwie, strzałki góra i dół po opcjach. `LabUI.variants(pill, { …, items: () => nazwy, current: () => obecna, onPick: nazwa => … })`; `.dark` na pigułce = ciemne menu. Podpięte w Glass Button, Furniture Configurator i Like Button.

**Wygląd `soft` (05.10.2026, kierunek Jarka z jednego portfolio):** `class="lab-ui soft"` na panelu. Płasko jak iOS, ruch jak Material Expressive, wszystko wygaszone. Suwak to pasek wypełniony do wartości, z nazwą w środku i liczbą na końcu: przeciąga się po całym pasku, liczbę można kliknąć i wpisać. `LabUI.seg` to tor z białym kciukiem, który sprężyście przesuwa się do wybranej opcji; przy więcej niż 3 lub długich opcjach przechodzi pod etykietę (`.stack`). `LabUI.check` to switch, którego gałka rozciąga się przy wciśnięciu. `.acts` to przyciski jako pigułki jeden pod drugim, ostatni wypełniony. Kartę (ramka, zaokrąglenie, położenie) rysuje strona kafla. Na razie używa go Variant Pill.

**Rozciąganie pigułki (`cfg.stretch`, 0–1, domyślnie 0; `cfg.lift`, domyślnie 1):** wciśnięta pigułka rośnie do `lift`, pociągnięta w bok lekko się poszerza, a strzałki odsuwają się razem z krawędziami (kształt to `::before`, nazwa zostaje ostra). `pose(x, ms, ease)` ustawia to ręcznie i zwraca x środka.

**Karta i box (`lab-card`, `lab-frame`):** panel z `class="lab-ui soft lab-card"` staje się kartą obok sceny. Kafle na pełnoekranowym canvasie dodają `<div class="lab-frame"></div>` za canvasem: po otwarciu Customize ramka w kolorze strony zamyka scenę w zaokrąglony box. Like Button i Variant Pill robią box samą sceną.

**Przełącznik strony (`.lab-seg`, np. Light / Dark u góry kafla):** klasa `lab-seg` na pigułce i `LabUI.segThumb(el)`. Jeden kciuk sprężyście przesuwa się do wybranej opcji; śledzi `aria-checked` / `aria-pressed`, więc strona zmienia tylko te atrybuty. Kolor kciuka: `--seg-on` (ciemny na jasnej stronie, jasny pod `.dark`).

**Kafel w budowie (`lab-lock.js`, 05.10.2026, prośba Jarka):** `<script src="../../shared/lab-lock.js"></script>` jako pierwszy w `<head>` kafla chowa stronę za kartą z hasłem (wspólne dla wszystkich takich kafli; w kodzie tylko skrót SHA-256, nie samo słowo). Po otwarciu przeglądarka pamięta to w `lab.unlock`. `?thumb` przechodzi bez hasła (miniatura). Na planszy wpis z `locked:true`: okładka rozmyta pod ukośnymi paskami, kłódka i „Work in progress”, „WIP” zamiast „New”, bez podglądu na żywo. To blokada miękka: kto czyta kod, wejdzie. Odblokować kafel = usunąć skrypt i `locked`.

**Storybook (03.12.2026):** `shared/ui-kit.html` to jedno miejsce wszystkich kontrolek: plac zabaw (wspólny podgląd, kontrolki działają na siebie), tokeny (zmiana jednego koloru idzie do wszystkich paneli), katalog kontrolek z przykładem, wywołaniem i zachowaniem. Wygląd (Soft / Classic) i motyw (Light / Dark) u góry przełączają całą stronę. Stara wersja: `shared/_prev/ui-kit-v1.html`.

**Nowe buildery (03.12.2026):** `select(parent, { label, options: [[v, nazwa]], value, onChange })` (lista otwiera się pod polem albo nad nim, `options(list)` zmienia listę), `tabs(parent, { options, value, onChange })` (seg na całą szerokość bez etykiety, `disable(v, on)`), `actions(parent, [{ label, onClick, primary, quiet, title }])`, `note(parent, html)`, `readouts(parent, [{ key, label, unit, decimals }])` → `set(key, v)`. Suwak ma `auto`: wartość z zewnątrz (np. z materiałów) śledzona przez `setAuto(v)`, dopóki ktoś nie ruszy ręcznie; wtedy kropka przy nazwie i chip Auto (`onAuto`), `override(v)` pokazuje wcześniej ustawioną ręcznie. `seg` ma `disable(v)`. Poprawka: `.lab-ui [hidden]{display:none}`, bo `LabUI.show()` nie chował wierszy (dotyczyło m.in. Supercar Light i Apartment Walk).

**Panel szkicu w popupie tablicy (`LabHost`, 03.12.2026):** szkic otwarty w popupie v2 może zbudować swoje ustawienia w lewej kolumnie popupu:
`const host = window.parent !== window && parent.LabHost && parent.LabHost.panel(window);` → element `lab-ui soft` albo `null` (poza popupem, np. w kaflu). Gdy jest: buduj w nim przez `LabUI` i schowaj własny panel (scena dostaje całą szerokość). Lewa kolumna rośnie do 360 px, „About” zostaje pod panelem.

**Gęstość `compact` (03.12.2026, Jarek, styl dopisał LAB):** klasa `compact` obok `soft`: wiersze ok. 28–30 px, suwaki 30 px, lista wyboru jako tekst ze strzałką (pigułka tylko na hover i gdy otwarta), mniejsze seg, przełączniki, przyciski, notatki i odczyty; na dotyku cele 36–40 px. Panel szkicu w popupie tablicy (`LabHost`) dostaje ją zawsze. W storybooku przełącznik Comfortable / Compact obok Soft / Classic.
**Decyzja 03.12.2026 (Jarek, po porównaniu Soft / Compact / Bars):** zostaje domyślny `soft`, ten przestronniejszy. `compact` jest nadal w lab-ui.css, ale nic go nie używa (przełącznik zniknął ze storybooka); próbny `bars` LAB usunął. Panel szkicu w popupie tablicy: `hostp lab-ui soft`, boki kolumny 28 px.
**Reset na suwaku (03.12.2026, LAB, prośba Jarka o czytelne resety):** `slider({ …, def, reset: true })` pokazuje chip „Reset” (jak Auto), gdy wartość odejdzie od domyślnej; klik wraca i woła onChange. Na razie opcja: używają jej Physics sketch, plac zabaw w storybooku i suwaki w oknie technik na tablicy. Domyślnie dla wszystkich suwaków z `def`: do decyzji Jarka (zmieniłoby 27 projektów).
**03.12.2026 (Jarek):** soft `seg`/`tabs` jak filtr tablicy: ciemna pigułka (`--ui-on`) płynie pod wybraną opcją (0,45 s, cubic-bezier(.2,.8,.2,1), bez sprężyny), wybrana nazwa biała. Nowe `LabUI.swap(show, allPanes, dir)`: zmiana paneli pod zakładkami, nowy wchodzi z boku (0,42 s, ten sam ruch co kafle przy filtrach). Kolumna popupu tablicy ma pełną wysokość: pasek przyklejony do dołu panelu stoi w miejscu na każdej zakładce.
**`LabHost.footer(window)` (03.12.2026):** po `panel()` zwraca stopkę kolumny popupu (`hostf lab-ui soft`) poza przewijaną częścią, na główne akcje szkicu (np. Back to start, Drop); null poza popupem. Kolumna nie ma własnego paska przewijania (zabierał szerokość i przesuwał panel); cienki wskaźnik na krawędzi pokazuje się przy przewijaniu i po najechaniu.
**03.12.2026:** wygląd Classic nie jest używany (wszystkie 28 kafli na lab-ui mają `soft`); przełącznik Look zniknął ze storybooka. `LabUI.show()` rozwija i zwija wiersz zamiast przełączać hidden (zasada Jarka: nic nie wskakuje).
**Storybook jako strony komponentów (03.12.2026, Jarek):** `ui-kit.html#/c/<id>`: każda kontrolka ma u góry Playground (kontrolka na scenie, panel Properties zbudowany samym LabUI, kod z bieżącymi ustawieniami + Copy), potem Anatomy (części ponumerowane na kontrolce i opisane obok), Behaviour i API. Menu: Start (Everything together, Tokens), Inputs, Actions, Layout, Feedback. Nowa kontrolka `LabUI.text`. Bez przełącznika Classic (nieużywany). Nowy komponent = wpis w SPECS w ui-kit.html.
**Icon button (03.12.2026):** `LabUI.iconButton(parent, { icon, variant: soft|surface|solid|plain, size: sm|md|lg, label, onClick, href })` albo w HTML `<button class="ui-ibtn md soft" aria-label="…">${LabUI.icon('close')}</button>`; ikony labu: `LabUI.ICONS` (close, back, prev, next, expand, open, plus, minus, copy, reset, more, tune). Tablica: przyciski popupu = `ui-ibtn lg soft`, ikona otwierania kafla = `ui-ibtn md surface`. Storybook sam używa zestawu (Theme = Choice, Copy = Button).

### 03.12.2026: Tooltip, info, folded code, examples (the storybook in the Material 3 rhythm)
- `LabUI.tip(el, text)` and `LabUI.info(control, text)`: one quiet tooltip for the lab (a small card in the panel's colours, hairline, soft shadow, no arrow; 0.35 s hover delay, at once on keyboard focus, a tap on touch; Esc or scrolling hide it). Icon buttons show their label with it (no more native `title`).
- New icons: `check`, `info`, `chevron`.
- Storybook component page: code folded under a quiet "Code" bar with a copy icon; an (i) by every property (its text from the API table, or `p.info`); "Back to the defaults" unfolds only once something is changed; an Examples section (`spec.examples`); sections with a 22 px title, one lead line and 112 px between them. Properties stay inside the Playground (Jarek: no page-wide panel).
- Storybook frame: the menu at the left edge, the content centred in the room left (max 1080 px), "On this page" at the right edge (from 1360 px; the section in view marked, as in the Comarch DS docs).
- Fix: `.ui-gi{min-height:0}`. With `overflow:clip` (the swatch ring fix) an open group's rows did not shrink into the 0fr row, so unfolding jumped; folding was fine.

### 03.12.2026: Colour well, after Figma's picker
- `LabUI.color(parent, { label, value, alpha, presets, onInput, onChange })` → `{ row, set, get, open }` (set/get/onInput as before, so every piece keeps working).
- The row: a field with a round sample and the hex, typed in straight away (Enter applies, Esc goes back); with `alpha`, a percent.
- The sample unfolds the picker under the row (LabUI.show): a plane (saturation × brightness), a hue bar, an opacity bar with `alpha`, an eyedropper where the browser has one, Format Hex / RGB / HSL (remembered in localStorage `labui-color-format`) with its fields, presets.
- New icon `pipette`. Pieces bumped to `lab-ui.css?v=31`, `lab-ui.js?v=31` (physics-sketch: v=32, bumped by LAB; skate-* pieces do not load the kit).

### 03.12.2026: Motion (tokens, tones, effects) and the colour well as a menu
- Tokens on `:root` in lab-ui.css: `--m-quick / --m-moderate / --m-gentle` (140 / 240 / 400 ms in the subtle tone), curves `--e-standard / --e-enter / --e-exit / --e-spatial / --e-linear`.
  Tones: `html[data-motion=raw|soft|lively]` (subtle when unset), from the brain's motion scale. `--m-slow` slows everything (the storybook's ½× and ¼×).
- `LabUI.motion`: `play(el, effect, { out, dir })`, `t(name)`, `e(name)`, `tone(name)`, `duration(distance, size)` (120 + 16 √distance + 6 √size ms, 100 to 600, scaled to the tone), `EFFECTS`.
  Effects: fade, rise, pop, slide, unfold, glide, press. Reduced motion: rise, pop, slide become a fade; press is off.
- Rewired to the tokens: group (unfold), chevrons, Choice pill and Switch knob (glide), buttons and icon buttons (press), select list (pop), tooltip (rise), fields (fade), LabUI.show, LabUI.swap, the board's tile open icon.
  Not yet: the variants pill (its own tunable feel), the classic look, the lab card.
- Storybook: a Motion page (Start): a playground with lanes per curve and live controls; tone, speed, lanes; tones, durations, curves, effects at 1× and ¼×, the calculator, rules, reduced motion, API.
  Component pages list their effects under Behaviour, linked to the Motion page.
- Colour well: the picker is a menu over the page (`.ui-cpop`, one open at a time), under the field and right-aligned, above when there is no room; it pops out of the field. A press outside or Esc closes it. `inline: true` keeps it under the row (the anatomy). The open state is the field's ring (the sample's own ring was cut by the hex). New eyedropper icon.
- Select: one hover mark (`.ui-hl`) glides from option to option under the pointer (glide: moderate, standard), fades in where it lands and out when the pointer leaves; follows keyboard focus too. Helper `hoverMark(box, selector)` in lab-ui.js, ready for other lists.
- Optical centring: one-line text in labels, fields, Choice, buttons, select and the colour well uses `text-box: trim-both cap alphabetic`, so it sits in the middle whatever the font (Geist sat about 1.5 px high). Measured: within 0.2 px.
- A stacked Choice (under its label) spreads its options across the whole track (`flex:1 1 0`).
- Storybook: the Playground (component pages and Motion) has a full screen icon at its top right: it fills the window (stage and properties side by side), grows out of its box (clip-path, gentle · enter); the icon or Esc bring it back (Esc closes an open menu first). Kept in the page, not the browser's full screen, so menus and tooltips still show. New icon `collapse`.

### 03.12.2026: the storybook's holes
- Tokens for radius (`--r-item 10, --r-control 12, --r-box 16, --r-card 20, --r-panel 26, --r-pill`), type (`--t-body 13, --t-small 12.5, --t-micro 11.5`) and spacing (`--s-row 8, --s-gap 12`, plus `--ui-pad`) on every panel; the soft look uses them (with fallbacks outside a panel).
- Every transition in lab-ui.css is on the motion tokens now (the classic look, the lab card, the variants pill's highlight too); only the slider bar's .14s stays, as it follows the finger. The variants pill's step uses slide, its list's fades the tokens; its drag spring and morph stay the piece's own feel (cfg).
- Storybook: a Tokens page with Colour, Type, Radius, Spacing and a link to Motion; a Variants pill page (Navigation); anatomy pins sit beside their part, never on its text; the old motion numbers in the texts replaced by the effects.
- Board v2: the popup's round buttons show the kit's tooltip instead of the system's.
- Group: the space under the rows (padding-bottom) now folds with them; it used to drop in one frame (96 → 84 px) before the fold slid.
- Docs: what only shows in use is shown still on the page: the Tooltip pinned open (Playground: 'Pinned open', on by default; Anatomy names it), the Select's list open in the Anatomy with the tick and the hover mark (docTip, docList in ui-kit.html). The anatomy box grows to hold a list; pins sit above menus. Checked: every anatomy part of all 15 pages has its pin.

### 03.12.2026: Everything together in 3D
- `ui-kit-stage.js`: the stage is three.js (0.186.1 from the CDN) moved by shared/physics (Rapier). A ball (or box, wheel) thrown from 1.2 m at a wall of 10 light crates (wood, 0.45 kg) on concrete, wood or ice, seen from behind the thrower's shoulder; fog instead of a horizon; Compare puts two strips side by side.
- Friction and bounce Auto values now come from `pairProps()` of shared/physics (handbook or estimate), not the old demo table; a value set by hand goes to `asm.override`. Throw speed default 4 m/s (max 8). Press Throw or the stage. The 2D sketch stays as the fallback without WebGL or the CDN.
- The setups panel has more room at the top (18 px).

### 03.12.2026: the board on the kit's Choice
- `LabUI.seg` options can carry `{ count, icon }`; new `bare` (no label row), `ground: false` (the ink pill alone), `size: 'lg'` (34 px, body text); returns `box` and `count(v, n)`. Icons `list`, `grid`.
- Board v2: the section switch (Projects & Sketches / Techniques), the work filter and the techniques filter (with counts) and List / Grid (icons) are this Choice; their own CSS and indicator code are gone. The header switch is now the ink pill on a track (it was a white pill); unchosen filter names are muted, as everywhere in the kit.
- Storybook, Choice: props Counts, Icons, No label, Track, Size; examples: a filter on a page, icons, a section switch.

### 03.12.2026: page buttons on the kit
- `.lab-back`, `.lab-tune`, `.lab-close`, `.lab-mode` (with .lab-seg) in lab-ui.css: the look of Back, Customize, the panel's close and Light / Dark; `.dark` on a dark page. Storybook: Navigation > Page buttons.
- 24 pieces carry these classes; their own CSS keeps only where the buttons sit and their open / close morph (and their theme colours where a piece switches Light / Dark). Checked: the corners pixel for pixel against before, both themes' computed styles in the 14 pieces with Light / Dark, the close with the panel open in 6. Backups of the originals: session scratchpad chrome_backup_orig/.
- The dock under a piece stays the piece's own layout (its content, the variants pill and the page Choice, is already the kit).
