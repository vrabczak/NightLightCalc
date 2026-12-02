# TODO

## Přesnost noční osvětlenosti v pásmu 0,1–5 mlx

### Co ukázalo porovnání bez městské záře

- **Za jasné bezměsíčné noci vychází pozadí příliš nízké.** Aplikace počítá s 0,50 mlx, z toho 0,14 mlx připisuje hvězdám. U 29 terénních měření NPS se Sluncem pod −18°, Měsícem pod −5° a odhadovanou umělou září nejvýše 0,05 mlx byl medián naměřené osvětlenosti 0,85 mlx. Po odečtení odhadované umělé složky překročila měření výpočet v mediánu o 0,33 mlx. NPS uvádí jako referenci pro bezměsíčnou noc 0,80 mlx. [Data NPS](https://www.nps.gov/subjects/nightskies/nsdmap.geojson) · [Metodika NPS](https://www.nps.gov/subjects/nightskies/NSQmetrics.html)
- **Přesnější polohy těles samy nestačily.** Během čtyř nocí v Cherry Springs spadlo 1 414 měření do pásma 0,1–5 mlx. Průměrná absolutní odchylka byla 0,69 mlx u původního výpočtu a 0,70 mlx u nového. Výběr vycházel z naměřené hodnoty. Aplikace předpokládala jasno, údaj o oblačnosti u jednotlivých měření chybí. [Terénní měření Cherry Springs](https://www.nature.com/articles/srep26756)
- **Za soumraku se modely rozcházejí i přes hranici 5 mlx.** Pro NamibRand dne 5. 12. 2026 v 18:36 UTC vyšlo aplikaci 2,10 mlx, nástroji NVG Tool 2,08 mlx a modelu MoonShineR 5,54 mlx. Aplikace a NVG Tool sdílejí fotometrii USNO. [Metoda NVG Tool](https://nvgtool.com/method) · [MoonShineR](https://lokpoon.github.io/MoonShine_manual/lux_calculator.html)
- **Pod 0,50 mlx je důležitá oblačnost.** Na pláži Saunags v Lotyšsku byla při úplném zatažení naměřena horizontální osvětlenost 0,22 mlx. Aplikace pro stejný čas a místo spočítala 0,167 mlx. To je při současném nastavení OVC přibližně nejnižší dosažitelná hodnota. [Měření Saunags, tabulka 3](https://doi.org/10.3390/jimaging5080069)

### Co ověřit před změnou výpočtu

- [ ] Spočítat pro jasnou oblohu proměnné pozadí podle GAMBONS. Vzít mapu hvězdného a difuzního galaktického světla, přidat zvířetníkové světlo a vlastní svit atmosféry (*airglow*). Podle místa a času UTC určit viditelnou oblohu. Po započtení průchodu světla atmosférou sečíst fotopický jas přes celou oblohu s vahou podle úhlu dopadu na vodorovnou plochu. Výsledkem nahradit celých 0,50 mlx včetně hvězd. Slunce a Měsíc se už počítají samostatně. [Model GAMBONS](https://arxiv.org/abs/2408.17371)
- [ ] Ověřit citlivost na *airglow*. Pro první odhad použít typickou hodnotu a prověřit vliv roční doby, části noci a průměrné sluneční aktivity. Místní okamžitý svit zůstává zdrojem nejistoty. Pro kontrolu samotné geometrie dává GAMBONS při stejné čisté atmosféře, stejném *airglow* a výšce 0 m v NamibRand (24,95° j. š., 16,00° v. d.) 1,18 mlx dne 8. 12. 2026 ve 20:00 UTC a 1,28 mlx dne 9. 12. v 01:00 UTC. Obě hodnoty jsou modelové. [GAMBONS](https://gambons.fqa.ub.edu/) · [Model atmosférického svitu ESO](https://doi.org/10.1051/0004-6361/201219040)
- [ ] Na dalších jasných bezměsíčných nocích porovnat proměnný výpočet se současnou hodnotou 0,50 mlx i s referencí NPS 0,80 mlx. Pro všechny tři varianty použít stejné časy a lokality, vyhodnotit systematickou i absolutní odchylku v mlx a k ověření vyhradit celé noci mimo data použitá k doladění.
- [ ] Soumrakovou křivku ověřit na měřeních kolem hranice 5 mlx. Útlum oblačností ověřit zvlášť na odlehlých místech s měřením pod 0,50 mlx a doloženým stavem oblohy. Samotné pokrytí v osminách neurčuje, kolik světla mraky propustí. [Terénní studie útlumu oblačností](https://doi.org/10.1038/s41598-018-37817-8)

[Podrobné srovnání v místním sešitu](outputs/porovnani-tmave-oblohy/porovnani-01-5-mlx.xlsx)
