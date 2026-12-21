// Lab DS · tokens (15.12.2026). Jedno źródło prawdy dla storybooka i Figmy.
// Struktura = kolekcje zmiennych Figmy:
//   Primitives (1 mod)  → Color (Light, Dark, HC Light, HC Dark; w środku grupa intent/*, którą wybiera wariant komponentu)
//   Type (100, 112, 124, 135, 165, 200 = iOS Dynamic Type L, xL, xxL, xxxL, AX1, AX2) · Space/Radius/Motion (1 mod)
// Semantyka zawsze aliasuje prymitywy ({color.neutral.900}), więc w Figmie zmiana rampy idzie wszędzie.
// Tokeny trafiają do CSS jako zmienne na atrybutach (data-theme, data-variant, data-type), eksport DTCG: DS.exportDTCG().
(function () {
  // ---------- OKLCH → sRGB (rampy liczone percepcyjnie: równe kroki jasności w każdym kolorze) ----------
  const toHex = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  function oklch(L, C, H) {
    const h = (H * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
    let r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
    const gam = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
    return '#' + toHex(gam(r)) + toHex(gam(g)) + toHex(gam(bl));
  }
  const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
  const LIGHT = { 50: 0.962, 100: 0.945, 200: 0.89, 300: 0.81, 400: 0.70, 500: 0.60, 600: 0.52, 700: 0.44, 800: 0.36, 900: 0.27, 950: 0.20 };
  // chroma rośnie ku środkowi rampy i maleje na krańcach (inaczej jasne i ciemne kroki wychodzą poza gamut)
  const ramp = (H, Cmax, opt = {}) => Object.fromEntries(STEPS.map((s) => { const L = LIGHT[s] + (opt.dL || 0); const t = 1 - Math.abs(L - 0.58) / 0.42; return [s, oklch(Math.min(0.99, L), Cmax * Math.max(0.12, t) * (opt.cK || 1), H)]; }));

  const P = {
    neutral: ramp(85, 0.008),          // ciepła szarość jak tło labu (#f3f2ee), ledwo zabarwiona
    brand: ramp(268, 0.17),            // indygo labu
    red: ramp(25, 0.19),
    green: ramp(150, 0.15),
    // (16.12) ostrzeżenie: żywa żółć zamiast zgaszonego brązu; jasne i środkowe kroki jaśniejsze i bardziej nasycone, ciemne schodzą w ciepły brąz
    amber: Object.fromEntries([[50, .975, .035, 95], [100, .945, .085, 94], [200, .915, .12, 92], [300, .88, .15, 90], [400, .84, .165, 86], [500, .74, .15, 78], [600, .6, .125, 70], [700, .48, .1, 70], [800, .39, .08, 70], [900, .31, .06, 72], [950, .22, .042, 72]].map(([k, L, C, H]) => [k, oklch(L, C, H)])),
    blue: ramp(245, 0.15),
    // (18.12) złoto klubu: ciepły mosiądz, mniej nasycony niż żółć ostrzeżenia, żeby się z nią nie mylił
    gold: ramp(78, 0.085),
    // (18.12) malina promocji: między fuksją a czerwienią, dalej od czerwieni błędu (25), wyraźnie inna niż niebieskie info
    raspberry: ramp(355, 0.17),
    // (18.12) morska zieleń: dziewiąty odcień do kafelków grup w menu storybooka, żeby każda grupa miała swój
    teal: ramp(195, 0.09),
  };
  P.neutral[0] = '#ffffff'; P.neutral[1000] = '#0b0a09';
  // (16.12) skale alfa: atrament i biel z przezroczystością. Wypełnienia kontrolek biorą się z nich, więc działają na każdym tle
  //  (na bieli wychodzą jasnoszare, na szarym ciemniejsze, na pastelu łapią jego odcień). Jak systemFill w iOS i skale alfa w Radix.
  const A_STEPS = [3, 5, 8, 12, 16, 24, 40, 64];   // każdy krok ok. 1,6 raza większy
  const withA = (hex, pct) => hex + Math.round(pct / 100 * 255).toString(16).padStart(2, '0');
  P.inkA = Object.fromEntries(A_STEPS.map((a) => [a, withA(P.neutral[950], a)]));
  P.whiteA = Object.fromEntries(A_STEPS.map((a) => [a, withA('#ffffff', a)]));

  // ---------- Color: 4 mody, role semantyczne ----------
  // wartość = ścieżka prymitywu (alias), nie hex
  const r = (c, s) => `${c}.${s}`;
  // (16.12) wygląd labu: tło ciepłe, karty białe bez ramek, pola miękko szare, akcja główna = atrament (czerń / biel w ciemnym)
  const COLOR = {
    'bg':            { light: r('neutral', 50),  dark: r('neutral', 1000), hcLight: r('neutral', 0),   hcDark: r('neutral', 1000) },
    'surface':       { light: r('neutral', 0),   dark: r('neutral', 950),  hcLight: r('neutral', 0),   hcDark: r('neutral', 1000) },
    'surface-2':     { light: r('neutral', 50),  dark: r('neutral', 900),  hcLight: r('neutral', 50),  hcDark: r('neutral', 950) },
    'surface-3':     { light: r('neutral', 100), dark: r('neutral', 800),  hcLight: r('neutral', 100), hcDark: r('neutral', 900) },
    'border':        { light: r('inkA', 8),      dark: r('whiteA', 8),     hcLight: r('neutral', 900), hcDark: r('neutral', 100) },
    // kreska między podobnymi rzeczami: lżejsza niż krawędź karty czy pola
    'divider':       { light: r('inkA', 5),      dark: r('whiteA', 8),     hcLight: r('neutral', 900), hcDark: r('neutral', 100) },
    // poziomy powierzchni: strona (bg) → wpuszczone (szary baner, pole wyróżnienia) → karta (surface) → uniesione (menu, popover, wątek)
    'surface-sunken': { light: r('neutral', 50), dark: r('neutral', 1000), hcLight: r('neutral', 50), hcDark: r('neutral', 950) },
    'surface-raised': { light: r('neutral', 0),  dark: r('neutral', 900),  hcLight: r('neutral', 0),  hcDark: r('neutral', 950) },
    // drabina wypełnień kontrolek (alfa): spoczynek → hover → nacisk; mocne = tory i szkielety; wyłączone = ledwo widoczne
    'fill':          { light: r('inkA', 5),  dark: r('whiteA', 8),  hcLight: r('inkA', 8),  hcDark: r('whiteA', 12) },
    'fill-hover':    { light: r('inkA', 8),  dark: r('whiteA', 12), hcLight: r('inkA', 12), hcDark: r('whiteA', 16) },
    'fill-pressed':  { light: r('inkA', 12), dark: r('whiteA', 16), hcLight: r('inkA', 16), hcDark: r('whiteA', 24) },
    'fill-strong':   { light: r('inkA', 12), dark: r('whiteA', 16), hcLight: r('inkA', 24), hcDark: r('whiteA', 24) },
    'fill-disabled': { light: r('inkA', 3),  dark: r('whiteA', 5),  hcLight: r('inkA', 5),  hcDark: r('whiteA', 8) },
    'border-strong': { light: r('neutral', 500), dark: r('neutral', 500),  hcLight: r('neutral', 1000), hcDark: r('neutral', 0) },
    'text':          { light: r('neutral', 950), dark: r('neutral', 50),   hcLight: r('neutral', 1000), hcDark: r('neutral', 0) },
    'text-muted':    { light: r('neutral', 600), dark: r('neutral', 300),  hcLight: r('neutral', 900), hcDark: r('neutral', 100) },
    'text-disabled': { light: r('neutral', 300), dark: r('neutral', 700),  hcLight: r('neutral', 600), hcDark: r('neutral', 400) },
    'accent':        { light: r('neutral', 950), dark: r('neutral', 50),   hcLight: r('neutral', 1000), hcDark: r('neutral', 0) },
    'on-accent':     { light: r('neutral', 0),   dark: r('neutral', 950),  hcLight: r('neutral', 0),   hcDark: r('neutral', 1000) },
    'accent-subtle': { light: r('inkA', 5),      dark: r('whiteA', 8),     hcLight: r('inkA', 8),      hcDark: r('whiteA', 12) },
    'on-accent-subtle': { light: r('neutral', 950), dark: r('neutral', 50), hcLight: r('neutral', 1000), hcDark: r('neutral', 0) },
    'focus':         { light: r('blue', 500),    dark: r('blue', 300),     hcLight: r('neutral', 1000), hcDark: r('amber', 200) },
    // treść na zdjęciu, tkaninie i przyciemnieniu: taka sama w każdym motywie, bo zdjęcie się nie zmienia
    'on-image':      { light: r('neutral', 0),   dark: r('neutral', 0),    hcLight: r('neutral', 0),   hcDark: r('neutral', 0) },
    'image-ink':     { light: r('neutral', 950), dark: r('neutral', 950),  hcLight: r('neutral', 1000), hcDark: r('neutral', 1000) },
    // zasłona pod Sheet, Dialog i Command menu: krycie jest w samym tokenie. W ciemnym mocniejsza, bo czerń na prawie czarnej stronie ledwo widać
    'scrim':         { light: r('inkA', 40), dark: r('inkA', 64), hcLight: r('inkA', 64), hcDark: r('inkA', 64) },
    // kafelki grup w menu storybooka: subtelne tło z jasnego stopnia rampy i ikona z ciemnego stopnia tej samej rampy (kontrast ponad 7:1); w ciemnym odwrotnie
    'group-screens':  { light: r('green', 100), dark: r('green', 900), hcLight: r('green', 50), hcDark: r('green', 950) },
    'group-screens-ink': { light: r('green', 800), dark: r('green', 200), hcLight: r('green', 900), hcDark: r('green', 100) },
    'group-foundation': { light: r('brand', 100), dark: r('brand', 900), hcLight: r('brand', 50), hcDark: r('brand', 950) },
    'group-foundation-ink': { light: r('brand', 800), dark: r('brand', 200), hcLight: r('brand', 900), hcDark: r('brand', 100) },
    'group-actions':  { light: r('blue', 100), dark: r('blue', 900), hcLight: r('blue', 50), hcDark: r('blue', 950) },
    'group-actions-ink': { light: r('blue', 800), dark: r('blue', 200), hcLight: r('blue', 900), hcDark: r('blue', 100) },
    'group-forms':    { light: r('gold', 100), dark: r('gold', 900), hcLight: r('gold', 50), hcDark: r('gold', 950) },
    'group-forms-ink': { light: r('gold', 800), dark: r('gold', 200), hcLight: r('gold', 900), hcDark: r('gold', 100) },
    'group-navigation': { light: r('raspberry', 100), dark: r('raspberry', 900), hcLight: r('raspberry', 50), hcDark: r('raspberry', 950) },
    'group-navigation-ink': { light: r('raspberry', 800), dark: r('raspberry', 200), hcLight: r('raspberry', 900), hcDark: r('raspberry', 100) },
    'group-feedback': { light: r('amber', 100), dark: r('amber', 900), hcLight: r('amber', 50), hcDark: r('amber', 950) },
    'group-feedback-ink': { light: r('amber', 800), dark: r('amber', 200), hcLight: r('amber', 900), hcDark: r('amber', 100) },
    'group-overlays': { light: r('red', 100), dark: r('red', 900), hcLight: r('red', 50), hcDark: r('red', 950) },
    'group-overlays-ink': { light: r('red', 800), dark: r('red', 200), hcLight: r('red', 900), hcDark: r('red', 100) },
    'group-content':  { light: r('neutral', 100), dark: r('neutral', 900), hcLight: r('neutral', 50), hcDark: r('neutral', 950) },
    'group-content-ink': { light: r('neutral', 800), dark: r('neutral', 200), hcLight: r('neutral', 900), hcDark: r('neutral', 100) },
    'group-tools':    { light: r('teal', 100), dark: r('teal', 900), hcLight: r('teal', 50), hcDark: r('teal', 950) },
    'group-tools-ink': { light: r('teal', 800), dark: r('teal', 200), hcLight: r('teal', 900), hcDark: r('teal', 100) },
  };
  const MODES = ['light', 'dark', 'hcLight', 'hcDark'];
  const MODE_NAMES = { light: 'Light', dark: 'Dark', hcLight: 'HC Light', hcDark: 'HC Dark' };

  // ---------- Intent: 5 wariantów (komponent z data-variant="success" bierze całą paletę roli) ----------
  // dla każdego intentu: rampa + kroki w każdym trybie koloru
  // promo i member to nie znaczenia, tylko oferta marki (Jarek, 18.12.2026): kolory z ról marki, które każdy projekt ustawia pod siebie
  const INTENT_RAMP = { neutral: 'neutral', info: 'blue', success: 'green', warning: 'amber', danger: 'red', promo: 'raspberry', member: 'gold' };
  const INTENT_STEPS = {   // [fill, on-fill, subtle, on-subtle, border, text]
    light:   { fill: 600, onFill: 0, subtle: 50, onSubtle: 800, border: 500, text: 700 },
    dark:    { fill: 400, onFill: 1000, subtle: 900, onSubtle: 200, border: 600, text: 300 },
    hcLight: { fill: 800, onFill: 0, subtle: 50, onSubtle: 950, border: 900, text: 900 },
    hcDark:  { fill: 200, onFill: 1000, subtle: 950, onSubtle: 50, border: 200, text: 100 },
  };
  // neutral intent na krańcach rampy neutralnej
  const NEUTRAL_FIX = { light: { fill: 950, onFill: 0, subtle: 'inkA.5', onSubtle: 950 }, dark: { fill: 50, onFill: 950, subtle: 'whiteA.8', onSubtle: 50 }, hcLight: { fill: 1000, onFill: 0 }, hcDark: { fill: 0, onFill: 1000 } };
  // amber jest jasny: na wypełnieniu ciemny tekst
  const AMBER_FIX = { light: { fill: 400, onFill: 1000, subtle: 100, border: 600 }, dark: { fill: 300, onFill: 1000 }, hcLight: { fill: 300, onFill: 1000 }, hcDark: { fill: 200, onFill: 1000 } };
  // MEANINGS = znaczenia (Alert, Snackbar, Badge), OFFER = oferta marki (tylko Badge i Price). INTENTS = wszystkie role z paletą
  const INTENTS = Object.keys(INTENT_RAMP), MEANINGS = ['neutral', 'info', 'success', 'warning', 'danger'], OFFER = ['promo', 'member'], INTENT_KEYS = ['fill', 'on-fill', 'subtle', 'on-subtle', 'border', 'text'];
  const INTENT_NAMES = { neutral: 'Neutral', info: 'Info', success: 'Success', warning: 'Warning', danger: 'Danger', promo: 'Promo', member: 'Member' };
  const intentRole = (intent, mode) => {
    const rp = INTENT_RAMP[intent], st = { ...INTENT_STEPS[mode], ...(intent === 'neutral' ? NEUTRAL_FIX[mode] : intent === 'warning' ? AMBER_FIX[mode] : {}) };
    const n = (s) => (typeof s === 'string' ? s : s === 0 || s === 1000 ? r('neutral', s) : r(rp, s));
    return { 'fill': n(st.fill), 'on-fill': n(st.onFill), 'subtle': n(st.subtle), 'on-subtle': n(st.onSubtle), 'border': n(st.border), 'text': n(st.text) };
  };

  // ---------- Type: iOS Dynamic Type (pt = px), 6 modów jak w projekcie mobilnym ----------
  const TYPE_MODES = ['100', '112', '124', '135', '165', '200'];
  const TYPE_MODE_NAMES = { 100: '100% · L', 112: '112% · xL', 124: '124% · xxL', 135: '135% · xxxL', 165: '165% · AX1', 200: '200% · AX2' };
  //            role          weight  L    xL   xxL  xxxL AX1  AX2   lineHeight@L
  const TYPE = {
    // display: duże napisy na strony i aplikacje na komputer. Ciąg dalszy skali (+27–29% na krok), przy większym tekście rosną o tyle samo px co large-title
    'display-1':   [600, [72, 74, 76, 78, 82, 86], 80],
    'display-2':   [600, [56, 58, 60, 62, 66, 70], 64],
    'display-3':   [600, [44, 46, 48, 50, 54, 58], 52],
    'large-title': [600, [34, 36, 38, 40, 44, 48], 41],
    'title-1':     [600, [28, 30, 32, 34, 38, 43], 34],
    'title-2':     [600, [22, 24, 26, 28, 34, 39], 28],
    'title-3':     [600, [20, 22, 24, 26, 31, 37], 25],
    'headline':    [600, [17, 19, 21, 23, 28, 33], 22],
    'body':        [400, [17, 19, 21, 23, 28, 33], 22],
    'callout':     [400, [16, 18, 20, 22, 26, 32], 21],
    'subhead':     [400, [15, 17, 19, 21, 25, 30], 20],
    'footnote':    [400, [13, 15, 17, 19, 23, 27], 18],
    'caption-1':   [400, [12, 14, 16, 18, 22, 26], 16],
    'caption-2':   [500, [11, 13, 15, 17, 20, 24], 15],   // Apple ma 13; 15 trzyma rytm: im mniejszy tekst, tym luźniejsza interlinia
    // poza iOS: najmniejszy tytuł (karta, snackbar, imię) i etykiety kontrolek; rosną jak role o tym samym rozmiarze
    'title-4':     [600, [15, 17, 19, 21, 25, 30], 20],
    'label-1':     [500, [16, 18, 20, 22, 26, 32], 21],
    'label-2':     [500, [15, 17, 19, 21, 25, 30], 20],
    'label-3':     [500, [13, 15, 17, 19, 23, 27], 18],
    'label-4':     [500, [12, 14, 16, 18, 22, 26], 16],
    // kod, numery kierunkowe
    'code':        [500, [13, 15, 17, 19, 23, 27], 18],
  };
  // odstęp między znakami: im większy tytuł, tym ciaśniej; najmniejsze litery dostają odrobinę powietrza. Krój marki ma wąską spację, więc dostaje szerszą
  const TRACKING = { 'display-1': -0.03, 'display-2': -0.025, 'display-3': -0.02, 'large-title': -0.02, 'title-1': -0.01, 'title-2': -0.01, 'title-3': -0.01, 'headline': -0.01, 'caption-2': 0.005, 'caption-1': 0.005, 'label-4': 0.005 }, WORD = { display: 0.05, brand: 0.05, text: 0 };
  const typeAt = (role, mi) => { const [w, sizes, lh0] = TYPE[role]; const s = sizes[mi], lh = Math.max(s, Math.round(s * (lh0 / sizes[0]))); return { size: s, lh, weight: w, ls: TRACKING[role] || 0, ws: WORD[familyOf(role)] || 0 }; };

  // ---------- Space, Radius, Elevation, Motion ----------
  // skala odstępów; 12–15 to oddech strony (Jarek, 18.12.2026: „czasem potrzebne jest 160”)
  const SPACE = { 0: 0, 1: 2, 2: 4, 3: 8, 4: 12, 5: 16, 6: 20, 7: 24, 8: 32, 9: 40, 10: 48, 11: 64, 12: 80, 13: 96, 14: 128, 15: 160 };
  // jedna skala wysokości kontrolek: przycisk, przycisk z ikoną, chip, mały select stoją obok siebie i trzymają linię (16.12, Jarek)
  const CONTROL = { xs: 28, sm: 38, md: 48, lg: 56 };
  const ICON = { sm: 16, md: 18, lg: 20 };
  /* powtarzalne wymiary, które nie rosną z tekstem. Wartość i opis: [px, kiedy] */
  const SIZE = { 'pop-col': [320, 'Szerokość jednej kolumny karty przy kontrolce. Menu najwyżej jedna kolumna, Popover domyślnie jedna, kalendarz jedna. Dwa miesiące obok siebie to dwie kolumny + odstęp'],
    // wiersze list: minimum wysokości (Hug z minimum), dłuższy tekst może urosnąć (Jarek, 18.12.2026)
    'row-lg': [44, 'Minimum wysokości wiersza listy klikanego palcem: List item, Menu wyboru, Sidebar (44 = minimum pola dotyku)'],
    'row-md': [40, 'Minimum wysokości wiersza gęstszej listy obsługiwanej myszką: Menu akcji, Quick search, Command menu'],
    'row-sm': [36, 'Minimum wysokości wiersza zagnieżdżonego i trybu gęstego: podpoziomy Sidebaru, Sidebar „sm”'],
    site: [1280, 'Największa szerokość treści strony: nagłówek (Site header) i jego mega menu stoją w tej kolumnie, tło sięga krawędzi'] };
  // (16.12) skalowanie z Dynamic Type: tekst rośnie o k (body 17 → 33), kontrolki o 60% tego wzrostu, ikony o 75%, kreska ikon o 35%.
  //  Dzięki temu przy AX2 przycisk nie jest ani ściśnięty (tekst 2×, wysokość 1,57×), ani przesadnie wielki.
  const TYPE_K = { 100: 1, 112: 19 / 17, 124: 21 / 17, 135: 23 / 17, 165: 28 / 17, 200: 33 / 17 };
  const grow = (base, k, share) => Math.round(base * (1 + (k - 1) * share) * 10) / 10;
  const ICON_STROKE = { sm: 1.5, md: 1.6, lg: 1.75 };   // px na ekranie (non-scaling-stroke), nie jednostki siatki
  // gap = biały pierścień oddzielający od tła (awatar, pinezka, licznik), halo = poświata wokół pola przy fokusie i błędzie (Jarek, 18.12.2026)
  const BORDER = { hairline: 1, thin: 1.5, thick: 2, focus: 2, gap: 3, halo: 4 };
  // trzy kroje: brand = tytuły od 15 px w górę (w strefie 15–20 zawsze 600), text = wszystko inne od 11 do 20 px (400 i 500), mono = kod. Ta sama para rozmiar + grubość nigdy nie występuje w dwóch krojach
  // display: krój dużych napisów. Domyślnie ten sam co tytuły; projekt podmienia tylko ten jeden token, a interfejs zostaje bez zmian
  const FONT = { display: 'var(--font-brand)', brand: "'Plus Jakarta Sans', -apple-system, system-ui, sans-serif", text: "'Inter', -apple-system, system-ui, sans-serif", mono: "'Geist Mono', ui-monospace, 'SF Mono', Menlo, monospace" };
  const BRAND_ROLES = ['large-title', 'title-1', 'title-2', 'title-3', 'headline', 'title-4'], familyOf = (role) => (role.startsWith('display') ? 'display' : BRAND_ROLES.includes(role) ? 'brand' : role === 'code' ? 'mono' : 'text');
  const WEIGHT = { regular: 400, medium: 500, semibold: 600, bold: 700 };
  // (16.12, decyzja Jarka) promienie co 4 px, jak odstępy: zewnętrzny = wewnętrzny + odstęp zawsze trafia w skalę (12 + 8 = 20).
  // Prymitywy to cała skala; komponenty biorą ROLE, żeby nikt nie wybierał z jedenastu wartości na oko.
  const RADIUS = { 0: 0, 4: 4, 8: 8, 12: 12, 16: 16, 20: 20, 24: 24, 28: 28, 32: 32, 36: 36, 40: 40, full: 999 };
  const RADIUS_ROLE = { xs: [8, 'Checkbox, znacznik w menu, przycisk w polu'], sm: [12, 'Wiersz menu i listy, Search field, kciuk Segmented'], md: [16, 'Pole formularza, Segmented, Snackbar'], lg: [20, 'Menu, obraz w karcie'], xl: [28, 'Card, panel, wątek komentarzy'], xxl: [32, 'Duże sceny i okna'], pill: ['full', 'Pigułki i okrągłe kontrolki: Button, Chip, Badge, Counter, Icon button, Switch, Tabs pill, Size picker, paski postępu, tła ikon; kreator może zrobić z niego kwadrat. Kropki i Radio zostają kołem'], avatar: ['pill', 'Avatar i jego rodzina (grupa, kwiat, osoba w Cell, twarz Assistanta); domyślnie jak pill, kreator może go ustawić osobno (Jarek, 21.12.2026)'] };
  const MOTION = {
    // loop = jeden cykl zapętlonego oddechu w tle (puls kropki Badge, Skeleton, spokojny Loader). Przyda się przy trybie ograniczonego ruchu (Jarek, 18.12.2026)
    duration: { instant: 80, fast: 160, base: 260, slow: 420, slower: 620, loop: 1800 },
    // opóźnienia: ile interfejs czeka, zanim zareaguje (nie czas trwania). hint = dymki Tooltip i Hover card (Jarek, 18.12.2026)
    delay: { hint: 400 },
    easing: { standard: 'cubic-bezier(.22,.61,.36,1)', emphasized: 'cubic-bezier(.22,1,.36,1)', exit: 'cubic-bezier(.4,0,.2,1)', spring: 'cubic-bezier(.34,1.42,.64,1)', fold: 'cubic-bezier(.3,1.08,.4,1)', draw: 'cubic-bezier(.5,0,.2,1)' },
  };
  // pastelowe pary twarzy (tło, litera), jak w Split the Bill; w ciemnym trybie odwrócone przez color-mix w CSS
  const AVATAR = [['#fde2c8', '#8a4a12'], ['#d9e8ff', '#1d4d99'], ['#dcf2e2', '#226b3c'], ['#f7dae8', '#8c2b5c'], ['#e8e1ff', '#4b3a9e'], ['#fff1bf', '#7a5c00'], ['#d6f1f3', '#17646b'], ['#f2e3d5', '#6b4426'], ['#e3ecd2', '#4a5f1c'], ['#ffe0dc', '#9a2f22'], ['#dfe6ee', '#33475c']];
  // warstwy: co leży nad czym na stronie. W środku komponentu wystarczą 0–5
  const LAYER = { tip: [30, 'Dymek przy kontrolce'], header: [35, 'Nagłówek strony przyklejony na górze i jego mega menu'], menu: [40, 'Menu i kalendarz pod polem'], submenu: [41, 'Menu wychodzące z menu'], toast: [50, 'Snackbar'], popover: [60, 'Menu przypięte do ekranu'], hover: [75, 'Karta po najechaniu'], dialog: [80, 'Dialog, Side panel, Sheet, Command menu'], top: [1300, 'Dymek z pełnym tekstem, zawsze na wierzchu'] };
  const STATE = { disabled: 0.38 };   // krycie wyłączonej kontrolki. Hover, nacisk i fokus nie mają własnych tokenów: to kroki drabiny --c-fill-* i pierścień --c-focus
  // rozmycie: skala w px. xs-md to rozogniskowanie tekstu i ikon przy zmianie (przycisk w ładowaniu, licznik, Snackbar, kod), lg-xl to szkło (rozmycie tego, co leży pod spodem)
  const BLUR = { 0: [0, 'Bez rozmycia'], xs: [2, 'Zmiana napisu albo ikony: przycisk w ładowaniu, licznik, Icon button po akcji'], sm: [3, 'Znikająca treść w większym kawałku (zwijany blok kodu)'], md: [4, 'Zmiana napisu w Snackbarze'], lg: [12, 'Szkło: pole wyboru na ozdobnym tle'], xl: [14, 'Szkło: pasek na górze strony po przewinięciu'] };
  // szkło: ile powierzchni jest kryjące (reszta to rozmyte tło pod spodem). Przy ustawieniu systemu „ogranicz przezroczystość” wszystko idzie na 100% i bez rozmycia
  const GLASS = { alpha: [78, 'Szkło domyślne', 'surface-glass-alpha'], high: [84, 'Szkło mocniej kryjące (pasek na górze)', 'surface-glass-alpha-high'], low: [72, 'Szkło lżejsze (pole na ozdobnym tle)', 'surface-glass-alpha-low'] };
  // cienie: wartość na motyw. W Figmie to style efektów, bo zmienna nie umie trzymać cienia
  const ELEVATION = {
    1: ['Mała rzecz tuż nad tłem', (d) => (d ? '0 1px 2px rgb(0 0 0/.5)' : '0 1px 2px rgb(20 16 10/.08),0 1px 1px rgb(20 16 10/.05)')],
    2: ['Uniesiona karta, pinezka', (d) => (d ? '0 6px 20px rgb(0 0 0/.55)' : '0 6px 20px rgb(20 16 10/.10),0 2px 6px rgb(20 16 10/.06)')],
    3: ['Okna, menu i panele', (d) => (d ? '0 16px 44px rgb(0 0 0/.6)' : '0 16px 44px rgb(20 16 10/.14),0 4px 12px rgb(20 16 10/.06)')],
    float: ['Rzeczy, które pływają nad treścią: Snackbar, Tooltip', (d) => (d ? '0 0 0 1px rgb(255 255 255/.06),0 10px 24px -8px rgb(0 0 0/.5)' : '0 0 1px rgb(20 16 10/.22),0 1px 3px rgb(20 16 10/.05),0 10px 24px -8px rgb(20 16 10/.12)')]
  };

  // ---------- CSS ----------
  const v = (path) => { const [c, s] = path.split('.'); return P[c][s]; };
  const cssVar = (name) => `--${name}`;
  function buildCSS() {
    let css = ':root{';
    for (const [c, rmp] of Object.entries(P)) for (const [s, hex] of Object.entries(rmp)) css += `--p-${c}-${s}:${hex};`;
    for (const [k, px] of Object.entries(SPACE)) css += `--space-${k}:${px}px;`;
    for (const [k, px] of Object.entries(RADIUS)) css += `--radius-${k}:${px}px;`;
    for (const [k, [px]] of Object.entries(RADIUS_ROLE)) css += `--radius-${k}:var(--radius-${px});`;
    for (const [k, v] of Object.entries(BORDER)) css += `--bw-${k}:${v}px;`;
    for (const [k, [px]] of Object.entries(SIZE)) css += `--size-${k}:${px}px;`;
    for (const [k, v] of Object.entries(WEIGHT)) css += `--fw-${k}:${v};`;
    css += `--ws-brand:${WORD.brand}em;`;
    css += `--ws-display:${WORD.display}em;--font-display:${FONT.display};--font-brand:${FONT.brand};--font-text:${FONT.text};--font-mono:${FONT.mono};`;
    for (const [k, ms] of Object.entries(MOTION.duration)) css += `--dur-${k}:${ms}ms;`;
    for (const [k, e] of Object.entries(MOTION.easing)) css += `--ease-${k}:${e};`;
    for (const [k, ms] of Object.entries(MOTION.delay)) css += `--delay-${k}:${ms}ms;`;
    for (const [k, [z]] of Object.entries(LAYER)) css += `--layer-${k}:${z};`;
    css += '--pop-gap:var(--space-3);';   // wszystko, co wyskakuje z kontrolki, stoi w tej samej odległości
    for (const [k, o] of Object.entries(STATE)) css += `--state-${k}:${o};`;
    for (const [k, [px]] of Object.entries(BLUR)) css += `--blur-${k}:${px}px;`;
    css += '--blur-glass:var(--blur-xl);';
    for (const [, [pc, , name]] of Object.entries(GLASS)) css += `--${name}:${pc}%;`;
    /* rola „powierzchnia na zdjęciu” (Jarek 19.12): wszystko, co leży na mediach (panel rozmiarów, dalej plakietki, licznik galerii); kreator zmieni jej styl (pełna, półprzezroczysta, blur, glass), komponenty biorą tylko rolę; przy ograniczonej przezroczystości pełne tło przez tokeny szkła */
    css += '--surface-media-alpha:var(--surface-glass-alpha-high);--blur-media:var(--blur-glass);';
    css += '}\n';
    // ustawienie systemu „ogranicz przezroczystość”: szkło staje się pełnym tłem
    css += `@media (prefers-reduced-transparency: reduce){:root{--blur-glass:0px;${Object.values(GLASS).map(([, , name]) => `--${name}:100%;`).join('')}}}\n`;
    for (const m of MODES) {
      css += `[data-theme="${m}"]{color-scheme:${m.toLowerCase().includes('dark') ? 'dark' : 'light'};`;
      for (const [role, mm] of Object.entries(COLOR)) css += `--c-${role}:var(--p-${mm[m].replace('.', '-')});`;
      // pływające nad treścią (float): bez obrysu; pierwsza warstwa rysuje miękką krawędź, druga daje wysokość. W ciemnym krawędź robi jasna, cienka linia
      for (const [k, [, f]] of Object.entries(ELEVATION)) css += `--elev-${k}:${f(m.includes('ark'))};`;
      css += `--edge-float:${m.includes('ark') ? '0 0 0 1px rgb(255 255 255/.06)' : '0 0 1px rgb(20 16 10/.22)'};`;
      css += `--hc:${m.startsWith('hc') ? 1 : 0};--bw:${m.startsWith('hc') ? 2 : 1}px;`;
      css += '}\n';
      // intent-base: wartości wszystkich znaczeń dla tego trybu (w Figmie: Color/intent). Siedzą na trybie, więc zagnieżdżony tryb (np. snackbar ink) podmienia je poprawnie
      css += `[data-theme="${m}"]{`;
      for (const it of INTENTS) for (const [k, p] of Object.entries(intentRole(it, m))) css += `--ib-${it}-${k}:var(--p-${p.replace('.', '-')});`;
      css += '}\n';
      // bez wariantu znaczenia kolory biorą akcent
      css += `[data-theme="${m}"]{--i-fill:var(--c-accent);--i-on-fill:var(--c-on-accent);--i-subtle:var(--c-accent-subtle);--i-on-subtle:var(--c-on-accent-subtle);--i-border:var(--c-accent);--i-text:var(--c-accent);}\n`;
    }
    // znaczenie to wartość property Variant (neutral, info, success, warning, danger); data-variant podstawia zmienne tego znaczenia (w Figmie wariant ma je podpięte wprost)
    for (const it of INTENTS) css += `[data-variant="${it}"]{${INTENT_KEYS.map((k) => `--i-${k}:var(--ib-${it}-${k});`).join('')}}\n`;
    TYPE_MODES.forEach((tm, mi) => {
      const k = TYPE_K[tm];
      css += `[data-type="${tm}"]{--tk:${k.toFixed(4)};--tkc:${(1 + (k - 1) * 0.6).toFixed(4)};`;
      for (const [n, px] of Object.entries(CONTROL)) css += `--ctl-${n}:${grow(px, k, 0.6)}px;`;
      for (const [n, px] of Object.entries(ICON)) css += `--ico-${n}:${grow(px, k, 0.75)}px;`;
      for (const [n, w] of Object.entries(ICON_STROKE)) css += `--ico-stroke-${n}:${grow(w, k, 0.35)}px;`;
      for (const role of Object.keys(TYPE)) { const t = typeAt(role, mi); css += `--t-${role}-size:${t.size}px;--t-${role}-lh:${t.lh}px;--t-${role}-weight:${t.weight};--t-${role}-strong:${Math.max(600, t.weight)};--t-${role}-ls:${t.ls}em;`; }
      css += '}\n';
    });
    // telefon: display schodzi w dół tej samej skali (1 → display-3, 2 i 3 → large-title)
    for (const role of Object.keys(TYPE)) css += `.t-${role}{font-size:var(--t-${role}-size);line-height:var(--t-${role}-lh);font-weight:var(--t-${role}-weight);font-family:var(--font-${familyOf(role)});letter-spacing:var(--t-${role}-ls);${['brand', 'display'].includes(familyOf(role)) ? `word-spacing:var(--ws-${familyOf(role)});` : ''}}\n`;
    css += `[data-form="mobile"] .t-display-1{font-size:var(--t-display-3-size);line-height:var(--t-display-3-lh)}[data-form="mobile"] :is(.t-display-2,.t-display-3){font-size:var(--t-large-title-size);line-height:var(--t-large-title-lh)}\n`;
    return css;
  }

  // ---------- eksport do Figmy (DTCG: kolekcje i mody jako $extensions, aliasy jako {ścieżka}) ----------
  function exportDTCG() {
    const out = { $schema: 'https://design-tokens.github.io/community-group/format/', collections: {} };
    const prim = {}; for (const [c, rmp] of Object.entries(P)) { prim[c] = {}; for (const [s, hex] of Object.entries(rmp)) prim[c][s] = { $type: 'color', $value: hex }; }
    out.collections.Primitives = { modes: ['Value'], tokens: { color: prim, space: Object.fromEntries(Object.entries(SPACE).map(([k, px]) => [k, { $type: 'dimension', $value: `${px}px` }])), radius: Object.fromEntries(Object.entries(RADIUS).map(([k, px]) => [k, { $type: 'dimension', $value: `${px}px` }])), border: Object.fromEntries(Object.entries(BORDER).map(([k, v]) => [k, { $type: 'dimension', $value: `${v}px` }])), size: Object.fromEntries(Object.entries(SIZE).map(([k, [px, use]]) => [k, { $type: 'dimension', $value: `${px}px`, $description: use }])), font: { display: { $type: 'fontFamily', $value: '{font.brand}', $description: 'Duże napisy. Projekt podmienia tylko ten krój' }, brand: { $type: 'fontFamily', $value: 'Plus Jakarta Sans' }, text: { $type: 'fontFamily', $value: 'Inter' }, mono: { $type: 'fontFamily', $value: 'Geist Mono' } }, weight: Object.fromEntries(Object.entries(WEIGHT).map(([k, v]) => [k, { $type: 'fontWeight', $value: v }])) } };
    out.collections.Color = { modes: MODES.map((m) => MODE_NAMES[m]), tokens: Object.fromEntries(Object.entries(COLOR).map(([role, mm]) => [role, { $type: 'color', $value: Object.fromEntries(MODES.map((m) => [MODE_NAMES[m], `{color.${mm[m]}}`])) }])) };
    out.collections.Primitives.tokens.blur = Object.fromEntries(Object.entries(BLUR).map(([k, [px, use]]) => [k, { $type: 'dimension', $value: `${px}px`, $description: use }]));
    out.collections.Primitives.tokens.glass = Object.fromEntries(Object.entries(GLASS).map(([k, [pc, use]]) => [k, { $type: 'number', $value: pc / 100, $description: use + '. Krycie powierzchni szklanej; przy „ogranicz przezroczystość” 1' }]));
    out.collections.Shape = { modes: ['Value'], tokens: { radius: Object.fromEntries(Object.entries(RADIUS_ROLE).map(([k, [px, use]]) => [k, { $type: 'dimension', $value: `{radius.${RADIUS_ROLE[px] ? RADIUS_ROLE[px][0] : px}}`, $description: use }]))   /* rola wskazująca na rolę (avatar → pill) idzie do Figmy jako alias prymitywu, bo kolekcja Shape aliasuje tylko Primitives */ } };
    // intent: 30 zmiennych w kolekcji Color (po 4 tryby); wariant Variant=Success ma podpięte intent/success/* (decyzja 17.12: wariant, nie mod)
    out.collections.Color.tokens.intent = Object.fromEntries(INTENTS.map((it) => [it, Object.fromEntries(INTENT_KEYS.map((k) => [k, { $type: 'color', $value: Object.fromEntries(MODES.map((m) => [MODE_NAMES[m], `{color.${intentRole(it, m)[k]}}`])) }]))]));
    out.collections.Type = { modes: TYPE_MODES.map((t) => TYPE_MODE_NAMES[t]), tokens: {} };
    for (const role of Object.keys(TYPE)) out.collections.Type.tokens[role] = { size: { $type: 'dimension', $value: Object.fromEntries(TYPE_MODES.map((t, i) => [TYPE_MODE_NAMES[t], `${typeAt(role, i).size}px`])) }, lineHeight: { $type: 'dimension', $value: Object.fromEntries(TYPE_MODES.map((t, i) => [TYPE_MODE_NAMES[t], `${typeAt(role, i).lh}px`])) }, letterSpacing: { $type: 'number', $value: (TRACKING[role] || 0) * 100, $description: 'Odstęp między znakami w procentach rozmiaru' }, weight: { $type: 'fontWeight', $value: TYPE[role][0] }, family: { $type: 'fontFamily', $value: `{font.${familyOf(role)}}` } };
    const tmv = (fn) => Object.fromEntries(TYPE_MODES.map((t) => [TYPE_MODE_NAMES[t], fn(TYPE_K[t])]));
    out.collections.Type.tokens.control = Object.fromEntries(Object.entries(CONTROL).map(([n, px]) => [n, { $type: 'dimension', $value: tmv((k) => `${grow(px, k, 0.6)}px`) }]));
    out.collections.Type.tokens.icon = Object.fromEntries(Object.entries(ICON).map(([n, px]) => [n, { size: { $type: 'dimension', $value: tmv((k) => `${grow(px, k, 0.75)}px`) }, stroke: { $type: 'dimension', $value: tmv((k) => `${grow(ICON_STROKE[n], k, 0.35)}px`) } }]));
    out.collections.Motion = { modes: ['Value'], tokens: { duration: Object.fromEntries(Object.entries(MOTION.duration).map(([k, ms]) => [k, { $type: 'duration', $value: `${ms}ms` }])), delay: Object.fromEntries(Object.entries(MOTION.delay).map(([k, ms]) => [k, { $type: 'duration', $value: `${ms}ms`, $description: 'Ile interfejs czeka przed pokazaniem dymka (Tooltip, Hover card)' }])), easing: Object.fromEntries(Object.entries(MOTION.easing).map(([k, e]) => [k, { $type: 'cubicBezier', $value: e.match(/-?[\d.]+/g).map(Number) }])) } };
    out.collections.Elevation = { modes: MODES.map((m) => MODE_NAMES[m]), tokens: { shadow: Object.fromEntries(Object.entries(ELEVATION).map(([k, [use, f]]) => [k, { $type: 'string', $value: Object.fromEntries(MODES.map((m) => [MODE_NAMES[m], f(m.includes('ark'))])), $description: use + '. W Figmie styl efektu, nie zmienna' }])), opacity: { disabled: { $type: 'number', $value: STATE.disabled, $description: 'Wyłączona kontrolka' } } } };
    return out;
  }

  // ---------- kontrast WCAG (do testów i do strony kolorów) ----------
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  // kolor z alfą liczymy jako nałożony na podłoże (domyślnie surface), bo tak go widzi oko i tak liczy się kontrast
  const composite = (hex8, under) => { if (!hex8 || hex8.length < 9) return hex8; const a = parseInt(hex8.slice(7, 9), 16) / 255; const c = (i) => Math.round(parseInt(hex8.slice(i, i + 2), 16) * a + parseInt(under.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0'); return '#' + c(1) + c(3) + c(5); };
  const resolve = (role, mode, over) => { const x = v(COLOR[role][mode]); return x.length > 7 ? composite(x, over || v(COLOR.surface[mode])) : x; };
  const resolveIntent = (intent, key, mode) => { const x = v(intentRole(intent, mode)[key]); return x.length > 7 ? composite(x, v(COLOR.surface[mode])) : x; };

  window.DS = { LAYER, ELEVATION, P, COLOR, MODES, MODE_NAMES, INTENTS, MEANINGS, OFFER, INTENT_NAMES, intentRole, TYPE, TYPE_MODES, TYPE_MODE_NAMES, typeAt, familyOf, BRAND_ROLES, SPACE, RADIUS, RADIUS_ROLE, CONTROL, SIZE, ICON, ICON_STROKE, TYPE_K, BORDER, FONT, WEIGHT, grow, MOTION, STATE, BLUR, GLASS, AVATAR, buildCSS, exportDTCG, contrast, resolve, resolveIntent, composite, v };
  const st = document.createElement('style'); st.id = 'ds-tokens'; st.textContent = buildCSS(); document.head.appendChild(st);
})();
