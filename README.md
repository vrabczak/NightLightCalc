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

## Záložka Trať

1. Klikněte na **Nahrát GPX**. Vyberte jednu trasu, souvislý záznam letu nebo soubor se samostatnými body v pořadí letu.
2. Zkontrolujte **datum a čas vzletu v UTC**. Aplikace čte časové značky GPX i čas z Leaflet4Flight. Je-li ETA svázaná s pozdějším bodem, odvodí z ní vzlet. Čas bez pásma chápe jako UTC. Bez data nabídne den vybraný na mapě. Chybějící čas musíte doplnit.
3. Pokud se u některého úseku nedá určit doba letu z GPX, objeví se **Průměrná GS (kt)**. Předvyplněných **100 kt** můžete změnit. Tato rychlost platí pouze pro úseky s chybějícími údaji.
4. V grafu vyberte vzdálenost kliknutím, tažením, dotykem nebo šipkami. Otočný bod můžete vybrat i podle názvu nad grafem nebo tlačítkem pod ním. **Hlavní časová osa se nastaví na čas průletu** a po přepnutí na **Mapu** uvidíte letadlo ve vybraném místě. Přejetí myší bez kliknutí slouží jen k náhledu.

Vodorovná osa udává vzdálenost od vzletu v námořních mílích (NM). Nad grafem najdete také vzdálenost v km, čas průletu v UTC a osvětlenost v mlx. Svislá osa je do 1 mlx lineární, výše logaritmická.

V optimistickém modelu se záře okolí mění podle polohy na trati. Při oblačnosti se stejně jako v ostatních pohledech použijí koeficienty pro podmínky **za městem**. Aplikace zachová průběh trati z GPX. Pokud úsek protíná město, může se v grafu projevit vyšší záře.

Soubor zůstává v prohlížeči. V optimistickém modelu se pro oblasti podél trati stahují dlaždice Lorenzova atlasu. Osvětlenost se počítá pro vodorovnou plochu u hladiny moře. Výšku z GPX model nezohledňuje.

## Sledování letu na mapě

Po nahrání GPX přepněte na **Mapu**. Tyrkysová čára ukazuje trať. Jakmile zadáte vzlet a potřebnou rychlost, **hlavní časová osa v Mapě, Tabulce a Grafu pokryje celý let od vzletu do příletu**. Platí to i pro let přes půlnoc. Mapa se otevře na vybraném místě trati nebo u vzletu.

Datum a čas vzletu můžete změnit v záložce **Trať** nebo přes **Vzlet** vpravo nahoře. Změna posune začátek i konec osy a vrátí jezdec na vzlet. Při změně průměrné GS se přepočítá přílet i čas vybraného bodu na trati. Pokud jste čas nastavili přímo na ose, zůstane zachovaný nejvýše do nového příletu.

Posuňte jezdec nebo spusťte přehrávání. Mapa sleduje letadlo, silueta se natáčí ve směru letu a osvětlenost se přepočítává pro polohu letadla. Přehrávání se zastaví v cíli. Tlačítkem **Vzlet** vlevo dole se vrátíte na začátek letu. Když aktuální čas leží mimo let, zobrazí se u přehrávání tlačítko **Přílet**. Během letu můžete zvolit **Nyní**.

Mapu můžete přiblížit i ručně posunout. Při další změně času se opět vycentruje na letadlo a zachová přiblížení. Chcete-li sledování ukončit, v záložce **Trať** zvolte **Odebrat trať**.

Modul [gpx.ts](src/gpx.ts) načte v prohlížeči body trati a rozšíření Leaflet4Flight. [flight-plan.ts](src/flight-plan.ts) určí vzdálenosti v NM, dobu letu a případný čas vzletu. Funkce `flightPath` zachová všechny body GPX a `flightPosition` pro čas od vzletu vypočítá polohu letadla, směr letu a uletěnou vzdálenost. Pravidla pro časové značky, rychlosti a zdržení popisuje [specifikace](spec.md). Výpočty ověřuje `npm test`, čtení XML a sledování letu včetně přeletu půlnoci a 180. poledníku ověřuje `npm run test:browser`.

## Nasazení na GitHub Pages

V **Settings → Pages → Build and deployment → Source** vyberte **GitHub Actions**. Pro nasazení do prostředí `github-pages` stačí povolit větev `main`.

Při každém pushi do větve nebo vytvoření tagu proběhnou testy a produkční sestavení. Pouze po úspěšném sestavení větve `main` se obsah `dist/` nahraje a zveřejní. U ostatních větví a tagů má úloha `deploy` stav **Skipped**. Průběh i odkaz na web najdete v záložce **Actions** v běhu **Deploy to GitHub Pages**.

## Ovládání

- Posunutím mapy nebo kliknutím vyberete místo pod středovým zaměřovačem. Tlačítko **Moje poloha** u ovládání přiblížení přesune mapu na polohu zařízení.
- Vpravo nahoře můžete přepínat mezi tmavou mapou a standardním podkladem OpenStreetMap. Přes kterýkoli podklad lze zapnout poloprůhledný **Lorenzův atlas 2025**. Barvy ukazují modelovaný jas umělé záře v zenitu. Zobrazení atlasu nemění výpočet osvětlenosti. [Barevná stupnice atlasu](https://djlorenz.github.io/astronomy/lp/colors.html)
- U zaměřovače je celková osvětlenost. Kliknutím na hodnotu rozbalíte příspěvky Slunce, Měsíce, hvězd a ostatního pozadí oblohy. Mapa, tabulka i graf zobrazují slabé světlo v mililuxech (mlx) a od 1 000 mlx přepnou na luxy (lx).
- Oblačnost zvolíte uprostřed horního okraje mapy nebo v záložkách **Tabulka**, **Graf** a **Trať**. Volba je společná pro všechny pohledy a platí i pro celou trať. Výchozí volba **SKC** znamená jasnou oblohu.
- V nabídce **Model** vlevo nahoře na mapě vyberete způsob výpočtu osvětlenosti. Výchozí **pesimistický** model používá pevné noční pozadí a vynechává záři měst. **Optimistický** model počítá světlo hvězd a ostatní pozadí oblohy podle místa, data a času UTC a přičítá odhad záře měst. Je dostupný jen online. Volba je společná pro mapu, tabulku, graf i trať.
- V **optimistickém** modelu při FEW, SCT, BKN nebo OVC nastavíte **Základnu** oblačnosti ve stopách nad zemí (výchozí **2 000 ft AGL**). Výšku potvrďte klávesou Enter nebo opuštěním pole. Mapa, tabulka, graf i trať používají stejnou výšku a počítají odraz a zastínění světla okolních sídel pro podmínky **za městem**.
- Symboly obíhají kolem zaměřovače podle azimutu měřeného od geografického severu po směru hodinových ručiček. Postranní stupnice ukazují elevaci vůči obzoru. Kliknutím na pásmo **Rozbřesk a soumrak** zobrazíte časy pro vybraný den.
- Osvětlená část měsíčního symbolu ukazuje fázi ve zvoleném čase. Při poklesu tělesa pod obzor jeho symbol ztmavne.
- Bez platného letového plánu nebo po odebrání trati se používá 36hodinová osa od 00:00 UTC vybraného dne do 12:00 UTC následujícího dne. Zlatý pruh označuje den od východu do západu Slunce ve vybraném místě, fialový označuje noc. Po otevření je jezdec na aktuální minutě. Kliknutím na **Začátek intervalu** zvolíte datum a čas pozorování. Posuvník mění čas po minutách, šipky po hodinách. Tlačítko **Nyní** vrátí jezdec na aktuální čas.
- Záložka **Tabulka** uvádí osvětlenost podle zdroje, polohu těles, měsíční fázi a časy událostí pro stejné místo a okamžik. Všechny časy v aplikaci používají UTC.
- Záložka **Graf** ukazuje celkovou osvětlenost a elevaci Měsíce od západu Slunce do následujícího východu. Zobrazenou noc určuje střed časové osy, tedy polovina doby letu nebo 18:00 UTC vybraného dne na běžné ose. Pokud střed připadá na den, graf zobrazí nadcházející noc. Jezdec a přehrávání posouvají zvýrazněný čas v této noci. Před západem zůstane zvýraznění na levém okraji grafu, po východu na pravém. Jednotlivé minuty můžete odečítat také přímo v grafu myší, dotykem nebo šipkami.
- Volba **Do 5 mlx** zvětší slabé světlo. Levá osa je od 0 do 1 mlx lineární, s ryskou na 0,2 mlx, a nad 1 mlx logaritmická. Pravá osa udává elevaci ve stupních. Zlatý pruh nad grafem označuje dobu nad 5 mlx. Tlačítko **Celý rozsah** zobrazí celý průběh osvětlenosti za danou noc.
- V záložce **Kalendář** zvolíte měsíc a rok. První hodnota každého dne hodnotí měsíční svit od půlnoci do východu Slunce, druhá od západu Slunce do půlnoci. Skóre 0–100 % vychází z podílu daného úseku, kdy je Měsíc nad obzorem, a z osvětlené části jeho kotouče.
- Na úzkém telefonu zůstává časová osa u spodního okraje mapy, tabulky a grafu. Ke kartám Slunce a Měsíce se dostanete přes **Podrobnosti** pod mapou nebo tahem vzhůru po boční stupnici.

## Výpočet osvětlenosti

Výpočet předpokládá vodorovnou plochu u hladiny moře s otevřeným výhledem na celou oblohu. Mapa, tabulka, graf i trať používají pro polohy Slunce a Měsíce, měsíční fázi a vzdálenost knihovnu SunCalc 2.1.4. Ze stejných poloh se počítá osvětlenost podle USNO Circular 171. Výpočet převádí zdánlivé výšky ze SunCalcu na geometrické a uplatňuje korekci atmosférické refrakce podle USNO. Pro měsíční svit používá původní vztah pro úhlovou vzdálenost Měsíce od Slunce a vzdálenostní faktor USNO. Model zahrnuje přímé i rozptýlené světlo. Při poklesu Slunce pod −12° už je jeho příspěvek extrapolací. [SunCalc](https://github.com/mourner/suncalc/releases/tag/v2.0.0) · [USNO Circular 171, příloha B](https://archive.org/details/DTIC_ADA182110/page/131/mode/1up)

### Přirozené pozadí oblohy

**Pesimistický model** přebírá z programu USNO noční pozadí 0,50 mlx za jasna. Hvězdám připisuje 0,14 mlx podle Boumova průměrného odhadu a ostatnímu pozadí 0,36 mlx. [P. J. Bouma, Natural Illumination and Visibility at Night, s. 297](https://pearl-hifi.com/06_Lit_Archive/02_PEARL_Arch/Vol_16/Sec_53/Philips_Tech_Review/PTechReview-05-1940-296.pdf#page=2)

**Optimistický model** nahrazuje celých 0,50 mlx zjednodušeným výpočtem podle [GAMBONS](https://arxiv.org/abs/2101.01500). Pro každý okamžik včetně všech bodů grafu určí z místního hvězdného času a zeměpisné šířky, která část oblohy je nad obzorem. Světlo jednotlivých částí oblohy váží podle úhlu dopadu na vodorovnou plochu a útlumu v atmosféře.

- **Hvězdy** vycházejí z [mapy astrogo](https://github.com/TuSKan/astrogo/releases/tag/starmap-v2) podle katalogů Gaia DR3 a Hipparcos. Jas v pásmu Johnson V převádíme na odhad osvětlenosti pomocí [0,00254 mlx pro hvězdu nulté velikosti](https://arxiv.org/pdf/1405.4209#page=3).
- **Ostatní pozadí oblohy** zahrnuje difuzní světlo Mléčné dráhy odhadnuté z [map prachu SFD98](https://portal.nersc.gov/project/cosmo/data/dust/v0_1/maps/) podle [Kawary a kol., tabulka 2](https://arxiv.org/pdf/1701.00885#page=12), slabé mimogalaktické světlo, [zvířetníkové světlo](https://doi.org/10.1051/aas:1998105) podle polohy Země vůči Slunci a vlastní svit atmosféry (*airglow*).

Pro jasnou atmosféru u hladiny moře používáme efektivní optickou tloušťku 0,075 podle [zjednodušeného postupu GAMBONS, oddíl 5](https://arxiv.org/pdf/2408.17371#page=7). Pro svit atmosféry předpokládáme vrstvu ve výšce 87 km s typickým jasem 0,15 mcd/m² ve svislém směru před útlumem. Její skutečný jas může během noci výrazně kolísat. Aplikace nepoužívá živá měření tohoto svitu.

Například v NamibRand (24,95° j. š., 16° v. d.) vychází samotné přirozené pozadí za jasna 8. 12. 2026 ve 20:00 UTC na 1,12 mlx a 9. 12. v 01:00 UTC na 1,21 mlx. Slunce, Měsíc a záře měst se počítají zvlášť.

<details>
<summary>Zdrojová data a vytvoření tabulky</summary>

Data mise [Gaia Evropské kosmické agentury](https://www.cosmos.esa.int/gaia) zpracovalo konsorcium [DPAC](https://www.cosmos.esa.int/web/gaia/dpac/consortium). Mapu hvězd sestavil Rener Castro, [astrogo, licence MIT](public/astrogo-LICENSE.txt). Autory map SFD98 jsou D. J. Schlegel, D. P. Finkbeiner a M. Davis.

Tabulka `src/sky-map.ts` obsahuje součty v polích 6° × 6°. K jejímu obnovení stáhněte tři soubory z odkazů v [generátoru](scripts/build-sky-map.py) do `outputs/` a spusťte `python scripts/build-sky-map.py` v prostředí s balíčkem `astropy-healpix`. Běžné sestavení aplikace používá hotovou tabulku.

</details>

### Oblačnost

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

#### Odraz od oblačnosti a zastínění

Pro zataženou oblohu (OVC) používá optimistický model poměry **vodorovné osvětlenosti Eᵥ** ze [studie Kocifaje, Falchiho a Kundracika (2025), tabulka 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC12595471/#t01). Autoři simulovali Žilinu. Z obou variant atmosféry používáme tu s nízkou optickou tloušťkou aerosolů (AOD 0,1). Aplikace používá pouze hodnoty pro polohu **za městem**, vzdálenou od jeho okraje jeden průměr města. Tabulka udává poměr umělé osvětlenosti při zatažené a jasné obloze.

| Základna oblačnosti | 300 m | 1 000 m | 2 000 m | 4 000 m |
| --- | ---: | ---: | ---: | ---: |
| Poměr osvětleností | 0,4 | 1,8 | 3,9 | 5,0 |

Nízké oblaky vracejí světlo k zemi poblíž zdrojů. Zároveň brání části světla proniknout výš do atmosféry, odkud by se rozptýlilo i do vzdálenějších míst. Proto může za městem záře zeslábnout. Mezi výškami v tabulce aplikace lineárně interpoluje. Mimo rozsah použije nejbližší krajní hodnotu a uvede to u výsledku. Při 2 000 ft AGL (609,6 m) a OVC vychází poměr 1,02.

Pro částečnou oblačnost používáme [jednovrstvou aproximaci toku záření podle Zhang a kol., rovnice 2](https://doi.org/10.1175/JAS-D-22-0219.1). Pro podíl pokrytí `f` podle METAR a tabulkový poměr `R` je umělá osvětlenost `E = (1 − f) × E_jasno + f × R × E_jasno`. Tuto aproximaci přenášíme z krátkovlnného záření na noční osvětlenost. Skutečný vliv mezer mezi oblaky může být nelineární. Řádek **Umělá světelná záře** zahrnuje celý výsledek včetně odrazu a zastínění. Do součtu vstupuje jednou. Útlum přirozených zdrojů se počítá zvlášť.

**Více měst a vesnic.** [Lorenzův atlas](https://djlorenz.github.io/astronomy/lp/) už v každém bodě zahrnuje společný vliv okolních zdrojů za jasna. Aplikace upraví jejich souhrnnou záři podle pokrytí oblohy a výšky základny oblaků. V místě mezi obcemi mohou mraky současně zesílit světlo blízké vesnice a zeslabit světlo vzdáleného města. Samotný údaj z atlasu toto rozlišení neumožňuje. [Výpočet pro jednotlivé zdroje podle Kocifaje a Falchiho](https://doi.org/10.1093/mnrasl/slaf083) vyžaduje rozložení světelných emisí a závislost přenosu světla na vzdálenosti.

## Mapová data a offline režim

Při každém načtení produkční aplikace se na serveru ověří dostupnost nové verze. Jakmile se nová verze celá stáhne, stránka se automaticky obnoví. Bez připojení nebo při přerušené aktualizaci můžete dál používat poslední uloženou verzi.

Po prvním načtení produkční verze a dokončení ukládání dat fungují všechny záložky i bez připojení. **Jakmile prohlížeč ohlásí režim offline, aplikace přepne na pesimistický model**, i když už má pro místo uloženou dlaždici atlasu. Po obnovení připojení lze optimistický model znovu ručně vybrat.

Přibalený tmavý mapový podklad má nejvyšší podrobnost v Praze, regionální pokrytí v jejím okolí a přehledovou mapu světa. Další podrobné dlaždice, standardní podklad OpenStreetMap a barevnou vrstvu Lorenzova atlasu aplikace načítá online.

Po výběru optimistického modelu se z webu autora načte číselná dlaždice atlasu pro vybrané místo. Pokud je prohlížeč online, ale data atlasu jsou nedostupná nebo místo leží mimo pokrytí, aplikace zobrazí přirozené světlo včetně proměnlivého pozadí a vynechá městskou záři. [Lorenzův atlas 2025 a pokrytí](https://djlorenz.github.io/astronomy/lp/)

Polohy zobrazené na mapě, měsíční fáze a časy událostí zajišťuje SunCalc. Mapové dlaždice v `public/map` pocházejí z OpenFreeMap a používají schéma OpenMapTiles. Data přispěvatelů OpenStreetMap jsou dostupná pod licencí ODbL. [SunCalc](https://github.com/mourner/suncalc) · [OpenFreeMap](https://openfreemap.org/quick_start/) · [OpenMapTiles](https://openmaptiles.org/) · [OpenStreetMap](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

<details>
<summary>Obrazové podklady</summary>

Ilustrace karet vznikly vestavěným nástrojem ImageGen. Stín na měsíčním kotouči aplikace dopočítává pro vybranou fázi.

- `public/bodies/sun.webp` — “Create a single square scientific illustration asset for a compact astronomy app. Centered zoomed-in full solar disk occupying 78% of frame width. Isolated against solid PERFECT BLACK (#000000) deep space all the way to every edge. Realistic exquisite solar photography, rich golden orange chromosphere, intricate granular surface mottling, sunspots, small prominences and filaments. Thin luminous amber atmospheric edge with a restrained faint glow. Clean disk, evenly visible entire circumference. No other objects, no stars, no typography, no diagrams, no borders. Looks like an observatory solar telescope portrait, not a stylized emoji.”
- `public/bodies/moon.webp` — “Square astronomical image asset. A clear full moon disk viewed from Earth with realistic recognizable cratered lunar nearside surface and maria. Monochrome silvery lavender-grey moon on solid absolutely black space all the way to each edge. Entire round edge visible, disk precisely centered, fills about 85 percent of square width. Natural three-dimensional tonal modeling at rim, fine grain craters, high-detail realistic observatory photography, subtle cool amethyst cast to surface. No stars, no glow, no text, no border, no other elements.”

</details>
