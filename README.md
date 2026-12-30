# SingSong

Singing practice game sa totoong piano sheet. Umiilaw ang nota, sinusundan ng mic ang tono mo, at may report sa dulo kung ano ang dapat i-improve.

Kanta sa v1: Twinkle Twinkle Little Star.

## Patakbuhin sa sariling computer

```
python3 -m http.server 8000
```

Buksan ang http://localhost:8000. Huwag i-double click ang `index.html`: hindi maglo-load ang piano.

## Laman

- `index.html`: buong app (HTML, CSS, JavaScript). Walang build step, walang server.
- `account.js`: login at account (Firebase Authentication).
- `firebase-config.js`: Firebase project. Habang `null`, nakatago ang account button.
- `piano/`: recording ng piano, isang file bawat 3 semitone. Pangalan ng file = MIDI number.

## I-publish

Static site ito. Sa GitHub Pages: Settings > Pages > Deploy from a branch > `main`, `/ (root)`.
Kailangan ng HTTPS para gumana ang mic. HTTPS na ang GitHub Pages.

## Privacy

Sa browser lang binabasa ang boses. Walang ina-upload o nire-record.
Kung gagawa ng account: pangalan at email lang ang itinatago, sa Firebase Authentication. Hindi nakikita ng app ang password. Puwedeng burahin ang account anumang oras.

## Credits

- Piano: [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3) ni Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Pinaikli at inayos ang lakas.
- Music symbols: hango sa [Bravura](https://github.com/steinbergmedia/bravura) ng Steinberg, SIL Open Font License 1.1.
- Fonts: Baloo 2 at Old Standard TT, mula sa Google Fonts.
