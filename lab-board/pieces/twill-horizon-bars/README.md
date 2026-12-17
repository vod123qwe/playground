# Daily temperature (Twill)

Jeden boks, pięć wykresów z tych samych kresek. Zadanie z Iskry dnia 2026-12-16 „Wykres złożony jak horyzont”. Inspiracje: https://idl.uw.edu/papers/horizon, https://bencho.dev/blocks/uptime-bars, https://data.europa.eu/apps/data-visualisation-guide/data-dense-time-series

- **Jedna kreska = jeden dzień.** Strzałki zmieniają formę: zakres (domyślny), słupki, kalendarz, paski, horyzont. Kreski jadą na nowe miejsca, więc widać, że to te same dane.
- **Horyzont:** odchylenie powyżej 5° składa się i rysuje ciemniej na dole tej samej kreski.
- **Najechanie:** kreski układają się w schodki, dymek mówi datę i wartość. Liczba i nagłówek stoją w miejscu. Kliknięcie w wykres nic nie robi.
- **Dźwięk:** miękkie puknięcie na każdą kreskę, niżej dla zimnych dni, wyżej dla ciepłych. Przeglądarka pozwala grać dopiero po pierwszym kliknięciu na stronie. Wyłącznik: „Sound on” pod boksem.
- **Dotyk:** dymek zostaje po puszczeniu palca, znika po stuknięciu obok. **Klawiatura:** strzałki, Home, End, Escape.
- **Ograniczony ruch:** formy zmieniają się od razu.

**Dane:** prawdziwe temperatury dobowe z Krakowa, Open-Meteo (CC BY 4.0, podpis na stronie musi zostać). „Normal” to średnia z tych samych dni w latach 2016–2025.

**Plansza:** `?thumb=1` to nieruchomy kadr, `?demo=1` startuje z tego samego kadru i gra w pętli, bez dźwięku; `&clear=1` zdejmuje tło. Na tablicy boks działa wprost w kaflu (`?thumb=1&clear=1`), bez dźwięku. Do testów jest `window.ONE`.

Pliki składa skrypt z Twilla (`lab-ds/features/horizon-bars/build.mjs`), nie edytuj ich ręcznie.
