# Split the Bill

Kwadratowa karta z rachunkiem za kolację („Dinner at Taberna”, 120 €) dzielonym między znajomych. Szkic w labie, 04.12.2026. Inspiracja ruchem: blok „Huddle” na Bencho (awatar wskakuje, reszta robi miejsce); kod własny.

## Co się dzieje

- U góry stos twarzy (zachodzą na siebie, pierścień w kolorze karty oddziela je od siebie), po prawej plus.
- **Plus** dodaje osobę: nowa twarz wyskakuje z przodu (od zera, lekko ponad pełny rozmiar i z powrotem), a reszta jest przepychana w prawo falą, jedna po drugiej (34 ms odstępu, sprężyna).
- Gdy twarzy jest więcej, niż stos pokazuje (domyślnie 5), ostatnia wsuwa się w bąbel „+2”, bąbel lekko się nadyma, a liczba się przewija.
- **Kliknięcie w twarz** zdejmuje osobę (po najechaniu pojawia się mały „×”): znika, luka się zamyka, a ktoś czekający w bąblu wychodzi z niego na wolne miejsce. Siebie („You”, ikona osoby) nie da się zdjąć: zawsze jesteś na swoim rachunku.
- Pod spodem „split N ways” i kwota na osobę: cyfry przewijają się pojedynczo (liczba osób w górę, kwota w dół).
- Po najechaniu na twarz tooltip z design systemu labu (`LabUI.tip`): „Ana pays €30.00 · press to remove”, przy „You”: „You pay €30.00”. Bąbel mówi, kto się w nim schował („Also splitting: Ben and you”). Tooltip sam przechodzi w ciemny wygląd.
- Najwyżej 12 osób, potem plus gaśnie.

## Zamknięcie rachunku (dwa warianty do porównania)

Ciemny okrągły przycisk z ptaszkiem obok kwoty zamyka rachunek (przy jednej osobie nieaktywny). Wariant wybiera się w panelu, grupa Closing.

1. **Send to everyone:** plus się chowa, twarze lekko się ściągają, a na każdej po kolei (co 90 ms, od lewej, razem z bąblem) ląduje zielony ptaszek, każdy z cichym „ping” o coraz wyższej nucie. Przycisk rozszerza się w zieloną pigułkę „Sent” (ptaszek się rysuje), a linia pod tytułem zmienia się w „Sent to 6 friends · Undo”. Undo albo ponowne kliknięcie „Sent” otwiera rachunek.
2. **Fold into a receipt:** zawartość karty odchyla się do tyłu i gaśnie, a karta zamyka się w pigułkę-paragon (312 × 72): trzy małe twarze, „Dinner at Taberna”, „€17.14 each · 7 people” i zielone kółko, w którym rysuje się ptaszek. Dźwięk: miękki szelest składania i głuche „tup”, potem ping. Kliknięcie w paragon rozkłada kartę z powrotem.

Gdy rachunek jest zamknięty, nie da się dodać ani zdjąć osoby.
- Czytnik ekranu dostaje komunikat „Ana joined. €30.00 each.”.

## Dźwięk

Jedno miękkie „pop” na zmianę, syntezowane w przeglądarce (bez plików): sinus z szybkim podbiciem wysokości plus oddech szumu pasmowego, przez filtr 2,6 kHz i kompresor, krótki i stłumiony. Dodanie idzie w górę i z każdą osobą o pół tonu wyżej; zdjęcie idzie w dół. Dźwięk budzi się przy pierwszym dotknięciu strony.

## Panel

Customize: Bill (suma), Closing (wariant zamknięcia), Stack (ile twarzy przed bąblem, zachodzenie), Sound (włącz, głośność), Motion (tempo). Ustawienia w przeglądarce (`lab.split-bill.v1`), jasny i ciemny tryb.

## Tablica labu

- `?thumb=1`: karta na starcie (Ty i dwie osoby); `&clear=1` bez tła.
- `?demo=1`: osoby same dochodzą, rachunek się zamyka i otwiera, potem osoby odchodzą, w pętli.
