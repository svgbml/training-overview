# Trainingsoverzicht

Zet krachttrainingen uit Hevy en activiteiten uit Strava in één overzicht. Hevy plaatst trainingen ook op Strava, waardoor ze in beide exports staan. Dit programma herkent die en telt ze één keer.

*English: one overview of Hevy workouts and Strava activities, with synced workouts counted once. Runs offline in your browser; use the English button at the top right.*

<!-- screenshots:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png"><img src="docs/screenshots/overview.png" alt="Trainingsoverzicht met verzonnen gegevens: een kalender met elke training, de uren per week en de sets van één training" width="1200"></picture>
<!-- screenshots:end -->

## Gebruiken

1. Download `Trainingsoverzicht.html` bij [Releases](../../releases/latest) en open het met een dubbelklik. Installeren is niet nodig en het werkt zonder internet.
2. Sleep je exports in het venster:
   - Hevy: Profiel, Settings, [Export & Import Data](https://github.com/DuarteSantos8/openGym/blob/main/docs/DATA_IMPORTS.md)
   - Strava: [Settings, My Account, Download your account](https://support.strava.com/en-us/articles/15401919-how-do-i-export-my-strava-data). Pak het archief uit en kies `activities.csv`. Zet je Strava-taal op Engels.
   - Slaap (niet verplicht), want Hevy en Strava leveren die niet. Uit Samsung Health: [Instellingen, *Download personal data*](https://www.samsung.com/us/support/answer/ANS10001379), en kies het bestand dat begint met `com.samsung.shealth.sleep.` en een datum. Een eigen CSV met de kolommen `datum` en `uren` werkt ook, met de dag waarop je wakker werd.

Tot die tijd zie je een voorbeeld met verzonnen gegevens.

## Wat het laat zien

- Een kalender met elke training als teken: vierkant voor kracht, rond voor hardlopen, een ruit voor de rest. Hoe groter, hoe langer. Klik erop voor de sets
- Uren per week, onder dezelfde kalender
- Geschat maximum per oefening en looptempo per keer
- Een waarschuwing als een oefening stilstaat
- Sets per spiergroep per week, met het gemiddelde
- Of je trainingen beter gaan na meer rustdagen of meer slaap
- Alle activiteiten met sets, hartslag en calorieën, met een zoekveld
- Filters op periode en soort, in het Nederlands of Engels

## Updates

Het programma kijkt hoogstens één keer per dag bij GitHub of er een nieuwe versie is. Dat gebeurt bij het openen, voordat je trainingen worden geladen. Daarna blokkeert de browser elke verbinding. Er gaan geen gegevens over je trainingen mee.

Klik op *Bijwerken* om te vervangen. In Chrome en Edge kies je dan het programmabestand; andere browsers zetten de nieuwe versie bij je downloads. Daar moet je je exports misschien opnieuw openen. Automatisch zoeken kan onderaan de pagina uit.

## Waar je op moet letten

- Een Hevy- en een Strava-training zijn dezelfde als Hevy ze zelf heeft geplaatst en de starttijd klopt, of als twee krachttrainingen minstens de helft van de tijd overlappen.
- Twee opnames van dezelfde sport die elkaar overlappen tellen één keer. De kortste blijft doorgestreept in de lijst staan.
- Het maximum is een [schatting volgens Epley](https://en.wikipedia.org/wiki/One-repetition_maximum), alleen bij sets tot en met 12 herhalingen.
- Hevy zet de spiergroep niet in de export. Het programma leidt die af uit de naam van de oefening (`muscles.js`). Bij 374 standaardoefeningen uit Hevy komt de belangrijkste spiergroep overeen met die van Hevy; de regels zijn deels op die lijst afgestemd. In een laatste controle met deels nieuwe namen, vóór de laatste aanpassing, was dat 167 van de 184. Eigen oefeningen en andere talen kunnen dus misgaan. Kies de groep dan zelf bij *Welke oefening telt waar*.
- Een set telt heel voor de belangrijkste spiergroep en half voor spiergroepen die meehelpen. Die telling voorspelde spiergroei en krachttoename het best in een [meta-analyse van 67 studies](https://doi.org/10.1007/s40279-025-02344-w). De kleurgrenzen van 5 en 10 sets komen uit een [eerdere meta-analyse](https://doi.org/10.1080/02640414.2016.1210197), waarin het verschil tussen die drie groepen net niet significant was (P = 0,074). Het zijn geen streefwaarden.
- Een oefening staat stil als het geschatte maximum minstens drie weken en drie trainingen niet hoger is geworden. Drie weken is de ondergrens die [Barbell Medicine](https://www.barbellmedicine.com/blog/training-expectations-understanding-stalls/) noemt; een wetenschappelijke vaste grens is er niet. De drie trainingen en het opnieuw beginnen na een pauze van drie weken zijn eigen keuzes. Zelfs een gemeten maximum verschilt per keer [ongeveer 4%](https://doi.org/10.1186/s40798-020-00260-z) (mediaan), dus de waarschuwing is een signaal.
- Oefeningen zonder gewicht, met ondersteuning of met alleen sets boven 12 herhalingen krijgen geen schatting en dus geen waarschuwing.
- Rust en slaap: elke training wordt vergeleken met het gemiddelde van de laatste drie keer binnen zes weken, per oefening bij kracht. Loopafstanden worden omgerekend met de formule van Riegel, die [tot een halve marathon goed klopt](https://doi.org/10.1186/s13102-016-0052-y). Een bewust rustige loop lijkt daardoor een slechtere prestatie.
- Er volgt pas een conclusie bij minstens 12 trainingen, en alleen als een permutatietoets op de rangcorrelatie van Spearman p < 0,05 geeft. Dat is een verband, geen oorzaak. Wie alle vier de combinaties en alle periodes bekijkt, komt ook door toeval weleens zo'n uitkomst tegen. De grens van 12 is een eigen keuze.
- Een rustdag is een dag zonder training voor het hele lichaam. Na 24 uur rust voor dezelfde spieren haalden getrainde mannen [minder herhalingen dan na 48 of 72 uur](https://doi.org/10.1519/JSC.0000000000001840) (16 deelnemers). De slaapgrens van 6 uur komt uit een [meta-analyse over slaaptekort](https://doi.org/10.1007/s40279-022-01706-y), waarin prestaties gemiddeld 7,6% lager waren.
- Het slaapbestand van Samsung Health is nagebouwd naar openbare voorbeelden en niet getest met een echt bestand.
- Geopende exports worden in je browser bewaard. *Gegevens wissen* verwijdert ze.
- Zet je eigen exports niet in deze repository.

## Voor ontwikkelaars

Er zijn geen dependencies. `train.js` leest en combineert de gegevens, `muscles.js` koppelt oefeningen aan spiergroepen, `recovery.js` leest slaap en vergelijkt trainingen, `app.js` en `style.css` zijn de interface, `updater.js` doet de updates (naar [tool-starter](https://github.com/svgbml/tool-starter)), `text.js` bevat de teksten en `example.js` het verzonnen voorbeeld.

```
node --test       # tests
node build.js     # maakt dist/Trainingsoverzicht.html
node check-update.js  # voert een update uit in een echte browser (heeft Playwright nodig)
```

Nieuwe versie uitbrengen: verhoog `version` in `tool.js` en start bij *Actions* de workflow *Release*.

Het lettertype is [Barlow](https://github.com/jpt/barlow), onder de [SIL Open Font License](fonts/LICENSE).
