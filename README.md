# Custom webOS Home - Polski

**To jest polska wersja (fork) projektu [webos-custom-home](https://github.com/zzeppieri/webos-custom-home) autorstwa [zzeppieri](https://github.com/zzeppieri).**

Oryginalny projekt jest udostepniony na licencji MIT. Niniejszy fork zawiera
pelne tlumaczenie interfejsu uzytkownika na jezyk polski.

---

Zamiennik ekranu glownego dla telewizjorow LG webOS - bez reklam, bez wierszy
rekomendacji, bez karuzeli rzeczy, ktorych nigdy nie obejrzysz. Tylko Twoje
aplikacje, zegar i pogoda na przyjaznym dla OLED niemal czarnym tle.

Dziala jako sideloadowana aplikacja webowa i (opcjonalnie) przejmuje **przycisk
Home** oraz **uruchamianie przy starcie**, dzieki czemu telewizor uruchamia sie
bezposrednio w tej aplikacji. Wszystko jest w paczce aplikacji: nie montuje
bindow, nie edytuje plikow systemowych, a zwykla deinstalacja przywraca
telewizor do stanu fabrycznego.

![Custom webOS Home - powitanie i zegar na animowanym tle gwiazdozbiorow z widgetem pogody](docs/main-page.png)

<p align="center">
  <img src="docs/home-animation.gif" width="49%" alt="Animowane tlo gwiazdozbiorow na ekranie glownym">
  <img src="docs/navigation.gif" width="49%" alt="Nawigacja miedzy ekranami za pomoca pilota">
</p>

> Zbudowane i przetestowane na **LG OLED, webOS 24 (Rockhopper 9.2.1), Chromium 108**.
> Inne zrootowane modele webOS 9/10 powinny dzialac; kod przycisku Home moze
> sie roznic (zobacz [Rozwiazywanie problemow](#rozwiazywanie-problemow)).

---

## Co otrzymujesz

- **Kierunkowy hub** - centralny zegar z czterema kierunkami: **Gora = Gry**
  (wejscia HDMI), **Dol = Streaming**, **Lewo = Media**, **Prawo = Rozne/Narzedzia**.
- **Prawdziwe uruchamianie** - kafelki uruchamiaja faktycznie zainstalowane
  aplikacje telewizora i przelaczaja wejscia HDMI przez LunaService
  (`applicationManager/launch`).
- **Widgety** - zegar analogowy + cyfrowy, data i aktualna temperatura/warunki
  z [Open-Meteo](https://open-meteo.com/) (bez klucza API). Ustaw swoje miasto
  w **Ustawienia > Lokalizacja** (wyszukiwanie miast, zapisywane na urzadzeniu)
  - bez potrzeby przebudowy.
- **Tryb ambient** - po 60s bezczynnosci przechodzi w wygaszacz z zegarem;
  wbudowany wygaszacz telewizora jest blokowany i zastepowany przez ten.
- **Ochrona audio eARC** - utrzymuje dzwiek na skonfigurowanym wyjsciu (np.
  amplituner eARC/ARC), ktory uruchomienie aplikacji lub zimny start moze
  przestawic na glosniki telewizora. Subskrybuje aktywne wyjscie dzwiekowe
  i przywraca je natychmiast po zmianie. Zobacz
  [`src/service/luna.ts`](src/service/luna.ts).
- **Przycisk Home + autostart** - wbudowany LunaService monitoruje przycisk
  HOME na pilocie i ponownie uruchamia aplikacje; hook init.d webosbrew
  uruchamia ja przy starcie. Zobacz
  [Jak dziala przejecie przycisku Home](#jak-dziala-przejecie-przycisku-home).
- **Zmiana kolejnosci i ukrywanie aplikacji** we wbudowanej nakladce Ustawien;
  uklad jest zapamietywany.

## Ekrany

Nawiguj czterema kierunkami na pilocie; krotkie **OK** uruchamia, dlugie
**OK** wchodzi w tryb zmiany kolejnosci.

| Gora - Gry (wejscia HDMI) | Dol - Streaming |
|:---:|:---:|
| ![Ekran gier z wejsciami PS5 i Switch](docs/gaming.png) | ![Ekran streamingu z lista aplikacji](docs/streaming.png) |
| **Lewo - Media** | **Prawo - Rozne > Ustawienia** |
| ![Ekran mediow z poziomym rzadem aplikacji](docs/media.png) | ![Nakladka ustawien w aplikacji](docs/settings.png) |

Przytrzymaj **OK** na dowolnym kafelku, aby zmienic jego pozycje (strzalki
przesuwaja, nacisniecja w innej osi przenosi do innej kategorii):

![Tryb zmiany kolejnosci - przesuwanie kafelka z przerywanym obrysem i paskiem podpowiedzi](docs/reorder.png)

## Stos technologiczny

Vite + React + TypeScript + Tailwind v4 + Framer Motion, pakowane za pomoca
webOS `ares` CLI.

> **Wazny szczegol budowania:** ten telewizor to **Chromium 108**, ponizej
> natywnego progu Tailwind v4 (Chrome 111, wymaga `oklch()` i `color-mix()`).
> [`vite.config.ts`](vite.config.ts) uzywa **Lightning CSS** jako transformatora
> z celem `chrome >= 108`, ktory konwertuje `oklch()` na hex i
> `color-mix()` na `rgba()`. **Nie usuwaj tego** - inaczej kolory beda bledne.

---

## Szybka instalacja (jednym kliknieciem)

Nie chcesz niczego budowac? Jesli Twoj telewizor jest juz
[zrootowany](https://github.com/webosbrew/webos-homebrew-channel) z wlaczonym
SSH, pobierz launcher dla swojego systemu z
[**najnowszego wydania oryginalnego projektu**](https://github.com/zzeppieri/webos-custom-home/releases/latest)
i uruchom go - pyta o IP telewizora i wykonuje reszte (instalacja + autostart
+ przejecie przycisku HOME) przez SSH. Bez Node, bez `ares` CLI, bez budowania.

| Twoj komputer | Plik | Jak uruchomic |
|---|---|---|
| **Windows 10/11** | `install.bat` | Dwuklik |
| **macOS** | `install.command` | Dwuklik (za pierwszym razem: klik prawym > Otworz) |
| **Linux / WSL / Git Bash** | `install.command` | `bash install.command` |

Lub z dowolnego terminala, to samo jako jednolinijkowiec:

```bash
ssh root@<IP_TV> "curl -fsSL https://github.com/zzeppieri/webos-custom-home/releases/download/v0.4.2/tv-install.sh | sh"
```

Zobacz [`installer/`](installer/) po szczegoly i deinstalator. Wolisz klasyczny
sideload przez `ares`? `ares-install --device tv <plik .ipk z wydania>`.

> **Amplituner eARC traci dzwiek przy wlaczeniu?** Niektore telewizory LG
> uruchamiaja amplituner eARC/ARC *zdesynchronizowany* po zimnym starcie lub
> wybudzeniu - telewizor pokazuje amplituner jako wyjscie dzwiekowe, ale nic
> nie slychac i trzeba recznie przelaczac eARC. **Wersja eARC** naprawia to
> automatycznie: dolaczony serwis ponownie negocjuje polaczenie eARC ~10s po
> kazdym starcie i wybudzeniu. Podnosi uprawnienia serwisu (przez `elevate-service`
> Homebrew Channel) i powoduje krotka (~2s) przerwe w dzwieku przy kazdym
> wlaczeniu, wiec jest to **osobna opcja** - uzywaj tylko jesli masz ten problem:
>
> ```bash
> ssh root@<IP_TV> "curl -fsSL https://github.com/zzeppieri/webos-custom-home/releases/download/v0.4.2/tv-install-earc.sh | sh"
> ```
>
> Wszyscy inni powinni uzyc standardowej instalacji powyzej (nie rusza eARC).

Wstepnie zbudowana aplikacja startuje z domyslna lokalizacja - **ustaw swoje
miasto bezposrednio w aplikacji** (Ustawienia > Lokalizacja > wyszukaj), bez
potrzeby przebudowy. Domyslna lista aplikacji jest wbudowana; aby zmienic
widoczne aplikacje, edytuj [`src/lib/apps.ts`](src/lib/apps.ts) i zbuduj ze
zrodla (ponizej).

---

## Wymagania wstepne

1. **Zrootowany / w trybie deweloperskim telewizor LG webOS.** Root przez
   [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel) jest
   zalecany (potrzebny do autostartu przy uruchomieniu). Zwykly tryb
   deweloperski LG dziala do sideloadowania i uruchamiania, ale **nie** do
   trwalosci przy starcie - zobacz [`docs/TUTORIAL.md`](docs/TUTORIAL.md).
2. **Node.js 18+** na Twoim komputerze.
3. **WebOS CLI:** `npm i -g @webos-tools/cli` (dostarcza polecenia `ares-*`).
4. **Profil urzadzenia ares** wskazujacy na Twoj telewizor - zobacz nizej.

## Konfiguracja

```bash
git clone https://github.com/BarrFarr/Testing.git
cd Testing
npm install
```

### Skieruj ares na swoj telewizor

Zarejestruj swoj telewizor raz (klucz SSH roota lub haslo trybu deweloperskiego):

```bash
ares-setup-device        # interaktywnie: dodaj urzadzenie o nazwie np. "tv" @ IP telewizora
ares-setup-device --list # potwierdz, ze jest na liscie
```

Skrypt wdrazania zaklada, ze profil nazywa sie **`tv`** i czyta IP telewizora
do kroku autostartu po instalacji. Mozesz je zmienic bez edycji kodu:

```bash
TV_DEVICE=mojtv TV_IP=192.168.1.50 npm run deploy
```

### Skonfiguruj co sie wyswietla

| Co | Gdzie |
|------|-------|
| Kafelki aplikacji, kategorie, kolory marki | [`src/lib/apps.ts`](src/lib/apps.ts) |
| Lokalizacja pogody (szer./dlug. geogr.) | [`src/service/weather.ts`](src/service/weather.ts) |
| Ikony aplikacji (dolaczone `.png`) | [`public/icons/`](public/icons/) |
| Kod przycisku HOME na pilocie | `HOME_CODE` w [`service/service.js`](service/service.js) |

> ID aplikacji musza odpowiadac aplikacjom **faktycznie zainstalowanym na Twoim
> telewizorze**. Wylistuj je za pomoca `ares-launch --device tv --listApp`, lub
> pozwol aplikacji polaczyc Twoje prawdziwe punkty uruchomienia w runtime
> (wywoluje `listLaunchPoints` i dodaje nieznane aplikacje do kategorii Rozne).

---

## Rozwoj

```bash
npm run dev      # projektuj w przegladarce desktopowej (wywolania luna sa no-op poza TV)
```

## Wdrazanie na telewizor

```bash
npm run deploy   # budowanie > pakowanie > instalacja > uruchomienie + ponowne uzbrojenie watchera Home
```

`npm run deploy` ([`scripts/deploy.mjs`](scripts/deploy.mjs)) wykonuje cala
petle. Pakuje aplikacje webowa (`dist/`) **i** serwis razem za pomoca
`ares-package --no-minify` (wbudowany minifikator ares nie radzi sobie z
nowoczesnym outputem Vite; Vite juz minifikuje), instaluje, a nastepnie
uruchamia `autostart.sh` serwisu przez SSH - poniewaz `ares-install` zabija
dzialajacy serwis, a bez ponownego uzbrojenia przycisk Home nie dziala do
nastepnego restartu.

Reczny odpowiednik:

```bash
npm run build
ares-package dist service -o . --no-minify
ares-install --device tv tld.my.customhome_*.ipk
ares-launch  --device tv tld.my.customhome
```

---

## Jak dziala przejecie przycisku Home

Uczynienie sideloadowanej aplikacji *prawdziwym* ekranem Home na webOS jest
normalnie niemozliwe - Home to podpisana, tylko do odczytu aplikacja Flutter.
Ten projekt omija to bez modyfikacji plikow systemowych:

- **Zarejestrowany wbudowany LunaService** ([`service/service.js`](service/service.js)).
  Rejestracja daje mu uprawnienia do wywolania `applicationManager/launch`
  (zwykly skrypt nie moze). Serwis:
  - `--boot`: przy zimnym starcie uruchamia aplikacje, ponawiajac proby az
    menedzer aplikacji bedzie gotowy.
  - `--watch`: wykonuje **nieblokujacy poll** kazdego urzadzenia
    `/dev/input/event*` i ponownie uruchamia aplikacje gdy wykryje przycisk HOME
    (kod `773` na tym pilocie). (Nieblokujacy odczyt jest kluczowy - blokujace
    odczyty na ~32 wezlach wejsciowych wyczerpuja 4-watkowa pule libuv i
    blokuja urzadzenie przenoszace HOME.)
  - Heartbeat co 1s wykrywa **wybudzenie z trybu czuwania** (duza roznica
    zegara) i ponownie uruchamia aplikacje, poniewaz autostart init.d dziala
    tylko przy zimnym starcie.
- **Hook init.d webosbrew** ([`service/autostart.sh`](service/autostart.sh)),
  zlinkowany symbolicznie do `/var/lib/webosbrew/init.d/`, uruchamia ten serwis
  przy starcie systemu.

Deinstalacja aplikacji (i usuniecie symlinku init.d) przywraca standardowe
zachowanie. Nic tutaj nie jest destrukcyjne.

## Rozwiazywanie problemow

- **Przycisk Home nie dziala / aplikacja sie nie uruchamia ponownie** - kod
  przycisku HOME na Twoim pilocie moze sie roznic od `773`. Polacz sie przez
  SSH, uruchom `cat /dev/input/event*`, nacisnij HOME i odczytaj kod; ustaw
  `HOME_CODE` w [`service/service.js`](service/service.js).
- **Kolory sa wyblakle / nieprawidlowe** - konwersja Lightning CSS nie dziala.
  Potwierdz, ze [`vite.config.ts`](vite.config.ts) celuje w `chrome >= 108`
  i przebuduj.
- **"Failed to minify code" przy pakowaniu** - pominales `--no-minify`. Zachowaj te flage.
- **Home przestaje dzialac po kazdym wdrozeniu** - instalacja zabila serwis i
  nie zostal ponownie uzbrojony. `npm run deploy` obsluguje to; jesli wdrazasz
  recznie, uruchom ponownie `autostart.sh` na telewizorze.
- **Aplikacja nie uruchamia kafelka** - to ID aplikacji nie jest zainstalowane
  na Twoim telewizorze. Sprawdz `ares-launch --device tv --listApp`.

## Autorstwo i podziekowania

Ten projekt jest polskim forkiem (tlumaczeniem) repozytorium
[webos-custom-home](https://github.com/zzeppieri/webos-custom-home) autorstwa
**[zzeppieri](https://github.com/zzeppieri)**. Caly oryginalny kod, architektura
i projekt naleza do oryginalnego autora. Niniejszy fork zawiera wylacznie
tlumaczenie interfejsu uzytkownika na jezyk polski.

Dodatkowe podziekowania:
- Animowane tlo gwiazdozbiorow to reimplementacja od podstaw w Canvas-2D
  inspirowana scena *"Calm Space | Constellations | Minimalism"* z Wallpaper
  Engine autorstwa **Volpots** (Steam Workshop item `3323607194`). Zadne
  oryginalne zasoby nie sa uzywane - wyglad jest zaimplementowany w kodzie.
- Dane pogodowe z [Open-Meteo](https://open-meteo.com/).
- Zbudowane na narzediach projektu [webOS Homebrew](https://www.webosbrew.org/).

## Licencja

[MIT](LICENSE) - Oryginalny projekt: Copyright (c) 2026 zzeppieri.

Ten fork jest udostepniony na tej samej licencji MIT. Dolaczone ikony aplikacji
stron trzecich w `public/icons/` sa wlasnoscia ich odpowiednich wlascicieli i
sa dolaczone wylacznie w celu interoperacyjnosci; zastap je wlasnymi jesli wolisz.
