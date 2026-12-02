# NightLightCalc

Jednostránková aplikace v TypeScriptu s Vitem a Leafletem pro sledování Slunce a Měsíce. Začíná v Praze v aktuálním čase UTC.

## Spuštění

Ve VS Code stiskněte **Ctrl+Shift+B** nebo z nabídky **Terminal → Run Task…** vyberte **Sestavit a otevřít v Chromu**. Úloha sestaví `dist/index.html` a soubory v `dist/assets`, spustí místní server na volném portu a otevře aplikaci v Google Chromu. Server ukončíte pomocí **Ctrl+C** v terminálu úlohy.

```sh
npm ci
npm run dev
```

Pro produkční sestavení s podporou instalace a offline provozu spusťte:

```sh
npm run build
npm run preview
```

Adresu místního serveru vypíše Vite. Pro nasazení zkopírujte obsah adresáře `dist` na statický web s HTTPS.

Příkaz `npm test` v Node.js 22.6 nebo novějším ověří výpočet a formátování osvětlenosti. Referenční testy dosazují do vzorců USNO také polohy z nezávislých efemerid JPL Horizons. Kontrolují slabý měsíční svit, přechod přes 1 lx během soumraku v Praze a odchylku od příkladů původního programu. [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) · [USNO Circular 171, výpočet ve FORTRANu](https://archive.org/details/DTIC_ADA182110/page/n22/mode/1up)

Příkaz `npm run test:browser` vyžaduje nainstalovaný Google Chrome. Pro místo a čas z obrázku 3 ověří v mapě, tabulce i grafu **61 mlx** při jasné obloze a **20 mlx** při oblačnosti OVC. Původní program pro jasnou oblohu uváděl 60,0 mlx, po dosazení poloh ze SunCalcu vychází 60,54 mlx. [USNO Circular 171, obrázek 3](https://archive.org/details/DTIC_ADA182110/page/n14/mode/1up)

## Nasazení na GitHub Pages

V **Settings → Pages → Build and deployment → Source** vyberte **GitHub Actions**. Pokud prostředí `github-pages` omezuje nasazení podle větví nebo tagů, povolte v něm ty, ze kterých chcete publikovat.

Každý push větve nebo tagu spustí testy a produkční sestavení. Po úspěchu workflow zveřejní obsah `dist/` na stejné adrese. Průběh i odkaz na web najdete v záložce **Actions** v běhu **Deploy to GitHub Pages**.

## Ovládání

- Posunutím mapy nebo kliknutím vyberete místo pod středovým zaměřovačem. Tlačítko **Moje poloha** u ovládání přiblížení přesune mapu na polohu zařízení.
- Vpravo nahoře můžete přepínat mezi tmavou mapou a standardním podkladem OpenStreetMap. Přes kterýkoli podklad lze zapnout poloprůhledný **Lorenzův atlas 2025**. Barvy ukazují modelovaný jas umělé záře v zenitu. Přičtení záře do výsledku ovládá samostatná volba **Záře měst**. [Barevná stupnice atlasu](https://djlorenz.github.io/astronomy/lp/colors.html)
- U zaměřovače je celková osvětlenost. Kliknutím na hodnotu rozbalíte příspěvky Slunce, Měsíce, hvězd a ostatního pozadí oblohy. Mapa, tabulka i graf zobrazují slabé světlo v mililuxech (mlx) a od 1 000 mlx přepnou na luxy (lx).
- Oblačnost zvolíte uprostřed horního okraje mapy nebo v záložkách **Tabulka** a **Graf**. Všechny tři výběry sdílejí jedno nastavení pro celý zobrazený interval. Výchozí volba **SKC** znamená jasnou oblohu.
- Volba **Záře měst** vlevo nahoře na mapě přičte odhad světla z měst rozptýleného oblohou. Po otevření aplikace je vypnutá. Stejnou volbu najdete v tabulce i grafu a všechny tři se přepínají společně.
- Symboly obíhají kolem zaměřovače podle azimutu měřeného od geografického severu po směru hodinových ručiček. Postranní stupnice ukazují elevaci vůči obzoru. Kliknutím na pásmo **Rozbřesk a soumrak** zobrazíte časy pro vybraný den.
- Osvětlená část měsíčního symbolu ukazuje fázi ve zvoleném čase. Při poklesu tělesa pod obzor jeho symbol ztmavne.
- Časová osa začíná v 00:00 UTC vybraného dne a končí ve 12:00 UTC následujícího dne. Zlatý pruh označuje den od východu do západu Slunce ve vybraném místě, fialový označuje noc. Po otevření je jezdec na aktuální minutě. Kliknutím na **Začátek intervalu** zvolíte datum a čas pozorování. Posuvník mění čas po minutách, šipky po hodinách. Tlačítko **Nyní** vrátí jezdec na aktuální čas.
- Záložka **Tabulka** uvádí osvětlenost podle zdroje, polohu těles, měsíční fázi a časy událostí pro stejné místo a okamžik. Všechny časy v aplikaci používají UTC.
- Záložka **Graf** ukazuje celkovou osvětlenost a elevaci Měsíce od západu Slunce do následujícího východu. Zobrazenou noc určuje střed časové osy, tedy 18:00 UTC vybraného dne. Pokud střed připadá na den, graf zobrazí nadcházející noc. Jezdec a přehrávání posouvají zvýrazněný čas v této noci. Před západem zůstane zvýraznění na levém okraji grafu, po východu na pravém. Jednotlivé minuty můžete odečítat také přímo v grafu myší, dotykem nebo šipkami.
- Volba **Do 5 mlx** zvětší slabé světlo. Levá osa je od 0 do 1 mlx lineární, s ryskou na 0,2 mlx, a nad 1 mlx logaritmická. Pravá osa udává elevaci ve stupních. Zlatý pruh nad grafem označuje dobu nad 5 mlx. Tlačítko **Celý rozsah** zobrazí celý průběh osvětlenosti za danou noc.
- V záložce **Kalendář** zvolíte měsíc a rok. První hodnota každého dne hodnotí měsíční svit od půlnoci do východu Slunce, druhá od západu Slunce do půlnoci. Skóre 0–100 % vychází z podílu daného úseku, kdy je Měsíc nad obzorem, a z osvětlené části jeho kotouče.
- Na úzkém telefonu zůstává časová osa u spodního okraje mapy, tabulky a grafu. Ke kartám Slunce a Měsíce se dostanete přes **Podrobnosti** pod mapou nebo tahem vzhůru po boční stupnici.

## Výpočet osvětlenosti

Výpočet předpokládá vodorovnou plochu u hladiny moře s otevřeným výhledem na celou oblohu. Mapa, tabulka a graf používají pro polohy Slunce a Měsíce, měsíční fázi a vzdálenost knihovnu SunCalc 2.1.4. Ze stejných poloh se počítá osvětlenost podle USNO Circular 171. Výpočet převádí zdánlivé výšky ze SunCalcu na geometrické a uplatňuje korekci atmosférické refrakce podle USNO. Pro měsíční svit používá původní vztah pro úhlovou vzdálenost Měsíce od Slunce a vzdálenostní faktor USNO. Model zahrnuje přímé i rozptýlené světlo. Při poklesu Slunce pod −12° už je jeho příspěvek extrapolací. [SunCalc](https://github.com/mourner/suncalc/releases/tag/v2.0.0) · [USNO Circular 171, příloha B](https://archive.org/details/DTIC_ADA182110/page/131/mode/1up)

Noční pozadí při jasné obloze má v programu USNO celkem 0,50 mlx. Z toho aplikace připisuje 0,14 mlx přímému světlu hvězd podle Boumova průměrného odhadu a zbývajících 0,36 mlx vykazuje samostatně. [P. J. Bouma, Natural Illumination and Visibility at Night, s. 297](https://pearl-hifi.com/06_Lit_Archive/02_PEARL_Arch/Vol_16/Sec_53/Philips_Tech_Review/PTechReview-05-1940-296.pdf#page=2)

Kód METAR udává podíl oblohy pokrytý oblaky. K odhadu jejich vlivu aplikace používá střed každé kategorie a předpokládá běžný oblak, pro který USNO uvádí třetinovou osvětlenost. Při zakrytém podílu `f` se čtyři příspěvky přirozeného světla násobí hodnotou `(1 − f) + f / 3`. Tento převod je odhadem aplikace. Skutečný útlum závisí také na hustotě oblaků a na tom, zda zakrývají Slunce nebo Měsíc. [USNO Circular 171, s. 8 a 20](https://archive.org/stream/DTIC_ADA182110/DTIC_ADA182110_djvu.txt) · [FAA, kategorie pokrytí oblohy v METAR](https://www.faa.gov/air_traffic/publications/atpubs/aim/aim0701.html)

| Oblačnost | Pokrytí v osminách | Přirozená osvětlenost vůči jasné obloze |
| --- | ---: | ---: |
| SKC | 0 | 100 % |
| FEW | 1–2 | 87,5 % |
| SCT | 3–4 | 70,8 % |
| BKN | 5–7 | 50 % |
| OVC | 8 | 33,3 % |

### Srovnání původního a nového výpočtu

V Praze (50,0755° N, 14,4378° E) byly obě verze porovnány po minutách po celý prosinec 2026 při jasné obloze a vypnuté městské záři. Z celkových 44 640 minut připadlo 22 079 na astronomickou noc (Slunce pod −18° podle původního výpočtu). V 95 % těchto nočních minut se celková osvětlenost lišila nejvýše o 0,74 mlx, největší rozdíl byl 1,28 mlx. Za soumraku a svítání (Slunce mezi −18° a 0°) byl medián absolutního rozdílu 2,05 % vůči původní hodnotě. Obě verze překročily hranici 5 mlx celkem 55krát v obou směrech dohromady. Odpovídající časy se v minutovém kroku lišily nejvýše o tři minuty.

| Terénní kontrola při kulminaci Měsíce (UTC) | Naměřeno | Původní výpočet | Nový výpočet |
| --- | ---: | ---: | ---: |
| Leticia, Kolumbie, 12. 8. 2022 04:59 | 254,8 mlx | 249,4 mlx | 248,6 mlx |
| Oregon, USA, 2. 8. 2023 09:01 | 66,2 mlx | 72,0 mlx | 71,5 mlx |

Pro dalších 334 minut převážně jasné noci ze 4. na 5. srpna 2023 v Oregonu činila průměrná absolutní odchylka od měření po zaokrouhlení 6,67 mlx u obou verzí. [Poon a kol., metodika a obrázek 4](https://doi.org/10.1111/2041-210X.14299) · [Minutová měření autorů](https://github.com/Crampton-Lab/MoonShine/tree/main/MEE%20raw%20data)

### Světelná záře měst

Atlas Davida Lorenze pro rok 2025 udává poměr umělého a referenčního přirozeného jasu v zenitu (LPI). Referenci 22 mag/arcsec² odpovídá přibližně 0,172 mcd/m². Pro otevřený obzor aplikace odhaduje příspěvek k vodorovné osvětlenosti jako `LPI × 0,172 × 2π` mlx. Koeficient 2π vychází z měření za jasných nocí v okolí Berlína. Pro výchozí polohu v Praze vrací atlas LPI přibližně 36,22, tedy asi **39 mlx** světelné záře. [Atlas Davida Lorenze a definice LPI](https://djlorenz.github.io/astronomy/lp/colors.html) · [Referenční jas zenitu](https://www.nps.gov/subjects/nightskies/NSQmetrics.html) · [Jechow a kol., oddíl 3.4](https://arxiv.org/html/2202.08258v1#S3.SS4)

Tento příspěvek představuje noční odhad za jasna. Pro stejné místo se přičítá jednou v každém okamžiku zobrazeného intervalu při všech volbách oblačnosti. Skutečný vliv mraků na městskou záři závisí mimo jiné na vzdálenosti světelných zdrojů a výšce oblačnosti. [Kocifaj a kol., model vlivu oblačnosti](https://doi.org/10.1073/pnas.2508001122)

## Mapová data a offline režim

Při každém načtení produkční aplikace se na serveru ověří dostupnost nové verze. Jakmile se nová verze celá stáhne, stránka se automaticky obnoví. Bez připojení nebo při přerušené aktualizaci můžete dál používat poslední uloženou verzi.

Po prvním načtení produkční verze a dokončení ukládání dat fungují astronomické výpočty ve všech záložkách bez připojení. Přibalený tmavý mapový podklad má nejvyšší podrobnost v Praze, regionální pokrytí v jejím okolí a přehledovou mapu světa. Další podrobné dlaždice, standardní podklad OpenStreetMap a barevnou vrstvu Lorenzova atlasu aplikace načítá online.

Po zapnutí záře měst se z webu autora načte číselná dlaždice atlasu pro vybrané místo. První načtení oblasti vyžaduje připojení. Dokud jsou data nedostupná, aplikace označí zobrazenou osvětlenost jako přirozenou. [Lorenzův atlas 2025 a pokrytí](https://djlorenz.github.io/astronomy/lp/)

Polohy zobrazené na mapě, měsíční fáze a časy událostí zajišťuje SunCalc. Mapové dlaždice v `public/map` pocházejí z OpenFreeMap a používají schéma OpenMapTiles. Data přispěvatelů OpenStreetMap jsou dostupná pod licencí ODbL. [SunCalc](https://github.com/mourner/suncalc) · [OpenFreeMap](https://openfreemap.org/quick_start/) · [OpenMapTiles](https://openmaptiles.org/) · [OpenStreetMap](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

<details>
<summary>Obrazové podklady</summary>

Ilustrace karet vznikly vestavěným nástrojem ImageGen. Stín na měsíčním kotouči aplikace dopočítává pro vybranou fázi.

- `public/bodies/sun.webp` — “Create a single square scientific illustration asset for a compact astronomy app. Centered zoomed-in full solar disk occupying 78% of frame width. Isolated against solid PERFECT BLACK (#000000) deep space all the way to every edge. Realistic exquisite solar photography, rich golden orange chromosphere, intricate granular surface mottling, sunspots, small prominences and filaments. Thin luminous amber atmospheric edge with a restrained faint glow. Clean disk, evenly visible entire circumference. No other objects, no stars, no typography, no diagrams, no borders. Looks like an observatory solar telescope portrait, not a stylized emoji.”
- `public/bodies/moon.webp` — “Square astronomical image asset. A clear full moon disk viewed from Earth with realistic recognizable cratered lunar nearside surface and maria. Monochrome silvery lavender-grey moon on solid absolutely black space all the way to each edge. Entire round edge visible, disk precisely centered, fills about 85 percent of square width. Natural three-dimensional tonal modeling at rim, fine grain craters, high-detail realistic observatory photography, subtle cool amethyst cast to surface. No stars, no glow, no text, no border, no other elements.”

</details>
