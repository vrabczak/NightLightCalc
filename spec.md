# NightLightCalc

Aplikace počítá osvětlenost z polohy, data, času UTC, oblačnosti a zvoleného modelu. Mapa, tabulka a graf sdílejí vybrané místo. Při sledování letu na mapě se místo i čas mění podél trati.

## Vliv oblačnosti na záři okolních sídel

Mapa, tabulka, graf i trať v optimistickém modelu vždy používají koeficienty pro podmínky **za městem**. Odraz a zastínění světla závisí na pokrytí oblohy a výšce základny oblaků (výchozí 2 000 ft AGL). Místní záře za jasna vychází z Lorenzova atlasu pro příslušné souřadnice. Pesimistický model městskou záři vynechává.

## Vstupní data trati

- Import probíhá v prohlížeči. Přijímá jednu trasu GPX (`rte`), jeden souvislý záznam (`trkseg`) nebo samostatné body (`wpt`) v pořadí souboru. Trasa má přednost před záznamem a doprovodnými body. Limity jsou 10 MiB a 50 000 bodů.
- Neplatné XML, chybné souřadnice, nejednoznačné úseky, neplatné časy a nulová délka vedou k chybě. Názvy bodů se zpracují jako text. Chybějící názvy na trase nahradí pořadová čísla. U záznamu se popisují krajní a pojmenované body.
- Kumulativní vzdálenost je součtem délek úseků po hlavní kružnici. Stejně jako Leaflet4Flight používáme poloměr Země 6 371 km a 1 NM = 1 852 m. Vzorky zahrnují otočné body a pravidelnou síť podle vzdálenosti.
- U běžného GPX určují doby přeletu rozdíly časů `time`. Mezi časovými značkami se čas rozdělí podle vzdálenosti. Mimo ně se použije rychlost vůči zemi v uzlech. U úseků bez rychlosti ji uživatel zadá jako průměrnou GS s předvyplněnou hodnotou 100 kt. Musí být kladná. Změna času vzletu posune všechny průlety o stejný interval.
- Leaflet4Flight ukládá do `rte/extensions/eta` desetinné hodiny. Atribut `etartept` označuje bod číslovaný od nuly. Od jeho času se pro výpočet vzletu odečte doba letu včetně zdržení. Pro každý úsek platí `doba [h] = delay výchozího bodu [h] + délka [NM] / gs cílového bodu [kt]`.
- Datum z `rte/extensions/date` nebo staršího `tdhHeader/date` je datem vzletu. Čas bez pásma vykládáme jako UTC. Půlnoc je platný čas. Čas i datum mohou v souboru chybět.

## Poloha letadla na trati

- Pro čas od vzletu se v původním plánu vyhledá příslušný úsek včetně nepojmenovaných bodů záznamu. Po odečtení zdržení odpovídá podíl uplynulého času podílu délky oblouku hlavní kružnice.
- Směr pohybu se měří od zeměpisného severu po směru hodinových ručiček. Během zdržení letadlo zůstává v bodě a míří k následujícímu odlišnému bodu. Před vzletem zůstává na začátku, po příletu v cíli s posledním příletovým směrem.
- Pro vykreslení se dlouhé oblouky rozdělí na kratší úseky. Trať i poloha letadla používají při překročení 180. poledníku spojitou zeměpisnou délku. Původní souřadnice zůstávají zachované pro výpočty osvětlenosti.

## Záložka Trať

- Po otevření záložky se zastaví přehrávání. Ovládání místa a časová osa jsou skryté. Pouhé otevření záložky nemění vybranou polohu ani čas.
- Uživatel může upravit předvyplněné datum a čas vzletu. Chybí-li datum, použije se den aktuálního pozorování v UTC. Chybí-li čas, pole zůstane prázdné. Bez platného data a času se graf nezobrazí.
- Průměrná GS se nabízí jen v případě potřeby. Prázdná, nulová nebo záporná hodnota zabrání výpočtu. Změna GS zachová vybraný bod a ručně zadaný vzlet.
- Osvětlenost se počítá pro polohu a UTC každého vzorku stejným modelem jako na mapě. Model, oblačnost a základna oblaků jsou společné pro všechny pohledy. Optimistický model používá místní hodnotu záře v každém vzorku. Do načtení celého profilu, při nedostupnosti atlasu nebo mimo jeho pokrytí se označí a zobrazí pouze přirozené světlo.
- Trať zachovává polohy bodů z GPX. Aplikace neplánuje oblety měst ani kvůli městské záři nemění vzdálenosti nebo časy průletů.
- Graf měří vzdálenost v NM a osvětlenost v mlx. Popisky otočných bodů odpovídají jejich skutečné vzdálenosti. Při nedostatku místa se na ose vynechají kolidující popisky, všechny body zůstanou dostupné pod grafem. Myš, dotyk, klávesnice i tlačítka umožní odečíst hodnoty včetně km a času UTC.
- Výběr vzdálenosti v grafu nebo otočného bodu nastaví hlavní osu na stejný okamžik jako údaj **Průlet UTC**. Volba platí i před prvním otevřením mapy. Při přechodu na mapu, tabulku nebo graf se použije poloha vybraného vzorku. Přejetí myší bez kliknutí ukáže dočasný náhled. Překreslení grafu ani načtení atlasu výběr na hlavní ose nemění.
- Nahrání dalšího souboru nahradí předchozí výsledek. Chybné GPX zobrazí zprávu bez starého grafu. GPX se neodesílá na server ani neukládá do trvalého úložiště.

## Hlavní časová osa

- Mapa, tabulka a graf sdílejí jediný interval. Při platném plánu začíná vzletem v UTC a končí příletem do posledního bodu včetně zdržení na předchozích úsecích. Osu nerozdělí půlnoc ani překročení 36 hodin. Jezdec zachovává přesný čas průletu i na letech kratších než minuta.
- Změna data nebo času vzletu v záložce Trať nebo v hlavním výběru data aktualizuje obě pole, oba konce osy i graf trati. Jezdec se vrátí na vzlet. Změna rychlosti přepočítá délku intervalu a čas vybraného vzorku. Ruční čas na ose se při zkrácení letu omezí nejvýše na nový přílet.
- Tlačítka krokování se přizpůsobí délce letu. Klávesy Home a End vedou na vzlet a přílet, šipky na posuvníku mění čas o minutu nebo u letů kratších než pět minut o sekundu. Přehrávání končí přesně v cíli. Mimo dobu letu je namísto tlačítka Nyní dostupný skok na přílet.
- Délka letu určuje popisky osy a střed intervalu pro výběr noci v grafu. Pruh dne a noci se přepočítá podle zobrazeného místa a intervalu. U mimořádně dlouhých intervalů nad 31 dní se tento pruh nezobrazuje.
- Chybí-li trať, platný vzlet nebo potřebná rychlost, použije se původní 36hodinová osa pozorování se zachovaným datem a časem.

## Sledování letu v záložce Mapa

- Mapa vykreslí nahranou trať i bez času vzletu. Neplatný čas nebo rozpracovaná změna rychlosti skryje letadlo. Odebrání trati a zahájení nového importu odstraní původní čáru, body i siluetu.
- Při prvním otevření mapy po nahrání nebo změně vzletu se použije vybraný průlet, jinak přesný čas vzletu včetně sekund. Tlačítko **Vzlet** vrací jezdec na začátek letu. Ostatní návraty na mapu zachovají vybraný čas.
- Při změně času na mapě, včetně přehrávání a krokování, se silueta natočí ve směru letu a střed mapy sleduje její polohu. Ruční posun umožní prohlížet okolí až do další změny času. Přiblížení se zachová. Bez trati funguje běžný výběr místa.
- Souřadnice, místní záře, osvětlenost a údaje o Slunci a Měsíci odpovídají poloze letadla při sledování nebo středu mapy po ručním posunu. Načtení dat atlasu ani změna oblačnosti neposouvají mapu nebo čas.

## Nasazení

GitHub Actions spouští testy a produkční sestavení pro všechny větve a tagy kromě jejich smazání. Nahrání artefaktu a nasazení do prostředí `github-pages` proběhne pouze po úspěšném sestavení při změně `refs/heads/main`. Vývojové větve ani tagy o nasazení nežádají.
