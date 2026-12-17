# NightLightCalc

Aplikace počítá osvětlenost z polohy, data, času UTC, oblačnosti a zvoleného modelu. Mapa, tabulka a graf vycházejí z jednoho místa. Pro let se místo i čas mění podél trati.

## Vstupní data trati

- Import probíhá v prohlížeči. Přijímá jednu trasu GPX (`rte`), jeden souvislý záznam (`trkseg`) nebo samostatné body (`wpt`) v pořadí souboru. Trasa má přednost před záznamem a doprovodnými body. Limity jsou 10 MiB a 50 000 bodů.
- Neplatné XML, chybné souřadnice, nejednoznačné úseky, neplatné časy a nulová délka vedou k chybě. Názvy bodů se zpracují jako text. Chybějící názvy na trase nahradí pořadová čísla. U záznamu se popisují krajní a pojmenované body.
- Kumulativní vzdálenost je součtem délek úseků po hlavní kružnici. Stejně jako Leaflet4Flight používáme poloměr Země 6 371 km a 1 NM = 1 852 m. Vzorky zahrnují otočné body a pravidelnou síť podle vzdálenosti.
- U běžného GPX určují doby přeletu rozdíly časů `time`. Mezi časovými značkami se čas rozdělí podle vzdálenosti. Mimo ně se použije rychlost vůči zemi v uzlech. U úseků bez rychlosti ji uživatel zadá jako průměrnou GS s předvyplněnou hodnotou 100 kt. Musí být kladná. Změna času vzletu posune všechny průlety o stejný interval.
- Leaflet4Flight ukládá do `rte/extensions/eta` desetinné hodiny. Atribut `etartept` označuje bod číslovaný od nuly. Od jeho času se pro výpočet vzletu odečte doba letu včetně zdržení. Pro každý úsek platí `doba [h] = delay výchozího bodu [h] + délka [NM] / gs cílového bodu [kt]`.
- Datum z `rte/extensions/date` nebo staršího `tdhHeader/date` je datem vzletu. Čas bez pásma vykládáme jako UTC. Půlnoc je platný čas. Čas i datum mohou v souboru chybět.
