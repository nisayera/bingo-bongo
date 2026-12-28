# Bingo-Abend

Bingo für den PC oder Fernseher. Der PC zieht und ruft die Zahlen aus, alle spielen mit dem eigenen Handy mit.

**Spielen:** https://nisayera.github.io/bingo-bongo/

## So geht's
1. Seite am PC öffnen.
2. Alle scannen den QR-Code, tippen ihren Namen ein und suchen sich Karten aus.
3. „Runde starten“, dann mit der Leertaste ziehen oder die Automatik laufen lassen.
4. Wer das Ziel erreicht, drückt am Handy auf „Bingo!“. Der PC prüft die Karte und zahlt aus.

## Regeln
- 75 Kugeln, Karten mit 5 × 5 Feldern, die Mitte ist frei.
- Standard: erstes Bingo eine Linie, zweites zwei Linien, drittes volle Karte. Jedes Ziel lässt sich gegen eines von 17 Mustern tauschen oder abschalten.
- Jede Karte zahlt in den Topf ein. Ausgezahlt werden 20, 30 und 50 Prozent (bei zwei Zielen 40 und 60).
- Nach einem Bingo haben alle anderen 6 Sekunden Zeit, ebenfalls zu rufen. Dann wird geteilt.
- Ein Fehlalarm sperrt die Taste für zwei Kugeln.
- Chips: jeder startet mit 100. Euro: reine Strichliste, am Ende steht da, wer wem was gibt. Die Seite bewegt kein echtes Geld.

## Tasten am PC
Leertaste: nächste Kugel oder weiter. A: Automatik. W: Zahl wiederholen.

## Technik
Reines HTML, CSS und JavaScript, kein Build. Die Handys verbinden sich per WebRTC direkt mit dem PC, vermittelt über den kostenlosen PeerJS-Server (wie bei duellumdiegeld). Alle Geräte brauchen Internet, und die Seite muss über eine Internetadresse laufen, zum Beispiel GitHub Pages. Der Spielstand bleibt beim Neuladen erhalten.

| Datei | Inhalt |
|---|---|
| `regeln.js` | Karten, Muster, Gewinnprüfung, Geld |
| `pc.js`, `pc.css` | Hauptgerät |
| `handy.html`, `handy.js`, `handy.css` | Handys |
| `tisch.js` | Verbindung am PC |
| `ton.js` | Ansage und Klänge |
