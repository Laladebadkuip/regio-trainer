# Een land toevoegen aan de Regio trainer

Elk land heeft een definitie in `tools/<land>.json`. De scripts maken daar de kaart en de achtergronden van.
`site/index.html`, `site/countries/index.json`, de gedeelde scripts en het publiceren horen bij de thread die Brazilië en Argentinië maakte.
Schrijf alleen `tools/<land>.json` en `site/countries/<land>*`. Mist er iets in de scripts of de pagina, vraag het die thread.

## Stappen

```bash
T=/mnt/project-files/regio-trainer/tools
bash $T/setup.sh                    # eenmalig: bibliotheken en kaartdata in /tmp/regio-work
cd /tmp/regio-work
python3 $T/provinces.py admin1.geojson MEX    # id's, namen, lengte- en breedtegraad
# schrijf $T/<land>.json
bash $T/build.sh <land>             # maakt <land>.json, <land>.jpg en <land>-flat.jpg
node $T/play.mjs <land>             # speelt elke meta een keer; moet "all good" geven
```

Bekijk daarna één screenshot (`<land>-<meta>-home.png`). Meld dan aan de Brazilië/Argentinië-thread dat het land klaar is, met de Nederlandse naam en het continent.
Die zet het in `index.json` met `continent`. Een ronde over een heel continent werkt dan vanzelf: die mengt alle metas van alle landen en deelt de voortgang.

Klein land (zoals Guatemala)? Zet `HR=1` voor zowel `setup.sh` als `build.sh`, anders wordt de achtergrond te wazig.

## De definitie

Kijk naar `brazil.json` (cijfers) en `argentina.json` (foto's).

- `id`, `name` (Nederlands), `iso` (adm0_a3), `idField: "iso_3166_2"` (postal is niet altijd uniek).
- `neighbours`: adm0_a3 van de landen eromheen. `bounds`: [west, zuid, oost, noord], ruim genoeg voor de buren. Een eiland buiten `bounds` valt weg.
  Neem alle landen mee die binnen beeld kunnen vallen, ook die niet grenzen aan het land: wat ontbreekt wordt zee.
- `iso` mag ook een lijst zijn: `["ISR", "PSX"]` is één kaart van twee gebieden samen. Zet ze dan niet ook in `neighbours`.
- Een eiland zonder buren krijgt `neighbours: []`. Nieuw-Zeeland: gebruik `bounds` [165, -48, 179.5, -33.5]. Alles voorbij 180 graden (Chatham) valt dan weg, en dat hoort zo.
- Rusland loopt over de datumgrens. Zet het oosten van `bounds` dan voorbij 180: [19, 38, 191, 78]. De kaart staat dan vanzelf goed. Eilanden boven 78 graden vallen weg. `detail` 0.02 is genoeg, en neem alle buren tot aan China en Japan mee, ook Turkije, Iran en Turkmenistan. Gebruik geen `HR=1`. De Krim hoort op de kaart bij Oekraïne, dus UA-43 en UA-40 zet je niet in een gebied.
- Heel breed land met een meta in een klein deel? Geef de rest van het land een paar grote gebieden als afleiding.
- Continenten: Zuid-Amerika, Noord- en Midden-Amerika, Afrika, Europa, Midden-Oosten, Azië, Oceanië.
- `detail`: hoe grof de grenzen zijn. 0.012 past bij Brazilië en Argentinië; neem minder bij een klein land: 0.003 past bij Nieuw-Zeeland, 0.0003 bij Israël of Qatar. Gebruik bij zulke kleine landen ook `HR=1`.
- `metas[]`: `id`, `name`, `ask` (de vraag), `note`, eventueel `labelSize` (standaard 46).
- `tips`: de notities van het land, een lijst met korte Nederlandse zinnen, op hetzelfde niveau als `name` en `metas`:
  `"tips": ["Nummers met 5 zijn mobiel en zeggen niets over de regio.", "Wegen met 2 cijfers volgen dit patroon niet."]`
  - Bron: de tekst die Lala voor het land plakte. Neem alleen over wat helpt bij het raden: uitzonderingen, wat een nummer niet zegt, hoe je iets herkent, wat je makkelijk verwart, en overlap tussen gebieden. Verzin er niets bij.
  - Hooguit ongeveer 6, elk 1 of 2 korte zinnen. Gewone tekst, geen HTML en geen links. Gaat het over één meta, begin dan met het onderwerp ("Wegnummers: ...").
  - Een tip mag een antwoord verklappen: hij staat open in de zijbalk als het land gekozen is, en dichtgeklapt tijdens een vraag.
- `note` bij een meta staat wel open naast de vraag. Zet daar dus alleen in hoe je het nummer leest, nooit waar een gebied ligt.
- Alleen tekst veranderd (`tips`, `note`, `ask`)? `node $T/tips.mjs <land>` zet die in het gebouwde bestand, zonder de kaart opnieuw te bouwen.
- `metas[].zones[]`: `id`, `provinces`, en `cue` (kort, zoals "4") of `name`. Elke provincie zit precies één keer in een zone. `labelAt: [lengte, breedte]` verplaatst het label.
- Zonder `questions` wordt elke zone met een `cue` één vraag. Zones zonder `cue` zijn dan afleiding.
- `metas[].questions[]`: `id`, `name`, `zones` (het donkerrood, allemaal aan te klikken), `light` (alleen bij veel lichtrood: de tweede stap), `also` (hoeft niet, maar is ook niet fout), en `images: ["<land>-<vraag>.jpg"]` of `cue`.
- `borders: "nuts3"`: fijnere grenzen voor Europa (Eurostat NUTS 3, districten), ook voor de buurlanden. Handig als netnummers of postcodes door een provincie lopen, zoals in Duitsland, waar Natural Earth alleen deelstaten heeft. `build.sh` regelt de rest. De id's zie je met `python3 $T/nuts.py && python3 $T/provinces.py admin1-nuts3.geojson DEU`.
- `hideProvinces: true`: geen dunne lijntjes tussen de provincies. Zet dit aan bij `nuts3`, want die lijntjes maken de kaart druk. `detail` rond 0.004 past bij een land zo groot als Duitsland.
- In `provinces` mag een id op `*` eindigen: `"DE2*"` is alles wat met DE2 begint. Een precies id of een langer begin in een andere zone gaat voor.
- `splits[]`: `{ "province": "MX-SON", "into": ["SON-n", "SON-z"], "polygon": [[lengte, breedte], ...] }` knipt een provincie met een ruwe lijn. Binnen de vorm wordt het eerste id, de rest het tweede. Alleen gebruiken als een gebied echt geen provinciegrenzen volgt.

Verander een `id` van een meta, zone of vraag niet meer als het land online staat: de voortgang hangt eraan.

## Geleerd van eerdere landen

- Kies je grenzen in deze volgorde: provincies van Natural Earth, dan `borders: "nuts3"`, dan pas `splits`. Buiten Europa kan een andere open bron, zie `_let_op` in `kenya.json`. Pas nooit `admin1.geojson` van een ander aan.
- De vraag (`cue`) blijft leesbaar tot ongeveer 5 tekens. Bij langere labels op de kaart helpt een kleinere `labelSize`.
- Laat verre eilanden (Canarische Eilanden, Azoren, Franse overzeese gebieden) weg via `bounds`, tenzij ze een vraag zijn.
- Kleine eilandjes en splinters onder 2 vierkante eenheden vallen vanzelf weg. Grote meren worden vanzelf blauw.
- Heeft een gebied meerdere ontwerpen (oud en nieuw kenteken, vier bushalteborden), zet ze dan allemaal in `images`. Het overzicht laat ze allemaal op de kaart zien, de quiz toont ze om de beurt.
- Een foto mag liggend of staand zijn. Snijd kaartje, tekst en watermerk met plaatsnamen eraf.
- `metas` over cijfers hebben geen foto's nodig: vraag Lala er dan ook niet om.

## Regels van Lala

- Verdeel een land in ongeveer 10 stukken, niet in 100. Vaak is alleen het eerste cijfer genoeg, soms de eerste twee.
- Lala kiest per land de metas. Metas kunnen door elkaar komen, elk met een eigen kaart.
- Voeg gebieden toe als afleiding, zodat het goede gebied niet het enige is.
- **Vaste regel van Lala: elk antwoord is 1 gebied en 1 klik.** Een antwoord wordt alleen opgeknipt waar het overlapt met een ander antwoord van dezelfde meta.
  Voorbeeld: gebied 1 is groot en gebied 2 ligt erin. Dan komen er twee gebieden op de kaart: 2, en wat er van 1 overblijft. Vraag 1 vraagt om allebei, vraag 2 alleen om 2.
  Losse stukken zonder overlap (Kyushu en Okinawa, twee kusten) zijn samen 1 gebied: een klik op een van de stukken is goed. `build-country.mjs` stopt als een land zich hier niet aan houdt.
- Nooit meer dan 3 gebieden per vraag, `zones` en `light` samen.
- **Vaste regel van Lala voor donkerrood en lichtrood op Plonk It: alleen donkerrood telt.** Lichtrood is waar iets volgens de tekst minder vaak voorkomt.
  Is er weinig lichtrood (minder dan ongeveer een kwart van het donkerrood), laat het dan weg. Zet het hooguit in `also`, dan is een klik erop niet fout.
  Is er veel lichtrood, zet het dan in `light`. De speler klikt eerst het donkerrode gebied aan (alle randen donkerrood) en daarna het lichtrode (alle randen oranje).
  De overlapregel geldt ook hier: lichte stukken die bij precies dezelfde vragen horen zijn samen 1 gebied.
- Heeft een land metas met heel andere gebieden, geef elke meta dan een eigen, simpele kaart (zie `ecuador.json` en `guatemala.json`).
- Het landmenu blijft op elk scherm zichtbaar.
- Bij een landschap of voorwerp zie je een foto en niet de tekst. De naam komt pas na het antwoord.
- De foto mag niets verklappen: snijd het kaartje eraf. Bij plaatjes van Plonk It van 1200x589 is dat alles rechts van 76,5% van de breedte.
- Verspil geen tokens: trek geen grenzen over en bekijk plaatjes alleen als het nodig is.
- Teksten zijn in het Nederlands, zonder lange streepjes.

## Bronnen

- Grenzen en achtergronden: Natural Earth, publiek domein. Districten in Europa: Eurostat/GISCO via Nuts2json (© EuroGeographics voor de grenzen).
- Plonk It: de tekst van een landpagina is te lezen. De foto's zijn afgeschermd voor bots. Omzeil dat niet; vraag Lala om ze in de thread te plakken. Lala heeft toegang tot Wikimedia geweigerd, dus vraag daar niet opnieuw om.
- Zeg erbij welke gebieden je uit een bron hebt en welke je hebt geschat.

## Verre eilanden

- `drop`: lijst van [west, zuid, oost, noord]; eilanden die daarin beginnen verdwijnen.
- `move`: `{province, by: [graden oost, graden noord]}` schuift een provincie dichterbij (zie japan.json, Okinawa). Zet dat ook in een tip.
- Een deel van het land vergroot eronder (Java): zie `_let_op` in indonesia.json. Bouw dat land niet met build.sh.

## Wereldkaart

`node $T/build-world.mjs` (in de werkmap) maakt `site/countries/world.json` uit `index.json` en de `iso` van elk land. Draai het opnieuw als er een land bij komt en neem `world.json` mee bij het bijwerken. Een land dat er niet in staat, werkt gewoon via het menu maar is op de wereldkaart niet te klikken.

De reliëfachtergrond (`world.jpg` en de scherpere stukken `world-<kolom>-<rij>.jpg`) komt uit `world-background.sh <werkmap>`. Die hoeft niet opnieuw als er alleen een land bij komt. De wereldkaart heeft dezelfde twee stijlen als de landen: `world*.jpg` is reliëf, `world-flat*.jpg` is Google-stijl. Met `relief` of `flat` erachter maak je er maar één.
