# Trainingsoverzicht

Zet krachttrainingen uit Hevy en activiteiten uit Strava in één overzicht. Hevy plaatst trainingen ook op Strava, waardoor ze in beide exports staan. Dit programma herkent die en telt ze één keer.

*English: one overview of Hevy workouts and Strava activities, with synced workouts counted once. Runs offline in your browser; use the English button at the top right.*

<!-- screenshots:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png"><img src="docs/screenshots/overview.png" alt="Trainingsoverzicht met verzonnen gegevens: totalen en een grafiek met de uren per week" width="1200"></picture>
<!-- screenshots:end -->

## Gebruiken

1. Open `Trainingsoverzicht.html` met een dubbelklik. Installeren is niet nodig en het werkt zonder internet.
2. Sleep je exports in het venster:
   - Hevy: Profiel, Settings, [Export & Import Data](https://github.com/DuarteSantos8/openGym/blob/main/docs/DATA_IMPORTS.md)
   - Strava: [Settings, My Account, Download your account](https://support.strava.com/en-us/articles/15401919). Pak het archief uit en kies `activities.csv`. Zet je Strava-taal op Engels.

Tot die tijd zie je een voorbeeld met verzonnen gegevens.

## Wat het laat zien

- Uren per week of per maand, verdeeld over kracht, hardlopen en overig
- Geschat maximum per oefening en looptempo per keer
- Alle activiteiten met sets, hartslag en calorieën
- Filters op periode en soort, in het Nederlands of Engels

## Waar je op moet letten

- Een Hevy- en een Strava-training zijn dezelfde als Hevy ze zelf heeft geplaatst en de starttijd klopt, of als twee krachttrainingen minstens de helft van de tijd overlappen.
- Twee opnames van dezelfde sport die elkaar overlappen tellen één keer. De kortste blijft doorgestreept in de lijst staan.
- Het maximum is een [schatting volgens Epley](https://en.wikipedia.org/wiki/One-repetition_maximum), alleen bij sets tot en met 12 herhalingen.
- Geopende exports worden in je browser bewaard. *Gegevens wissen* verwijdert ze.
- Zet je eigen exports niet in deze repository.

## Voor ontwikkelaars

Er zijn geen dependencies. `train.js` leest en combineert de gegevens, `app.js` is de interface, `text.js` bevat de teksten en `example.js` het verzonnen voorbeeld.

```
node --test       # tests
node build.js     # maakt dist/Trainingsoverzicht.html
```
