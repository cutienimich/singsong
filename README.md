# SingSong

Singing practice game sa totoong piano sheet. Umiilaw ang nota, sinusundan ng mic ang tono mo, at may report sa dulo kung ano ang dapat i-improve.

Kasama na ang Twinkle Twinkle Little Star para subukan. Puwedeng mag-upload ng sariling sheet: MusicXML (`.musicxml`, `.xml`, `.mxl`).

## Mga bersyon

- **v2.6.1**: Sinasala ang ugong, kalabog, at kaluskos ng gumagalaw na mic.
- **v2.6**: Mga tab na Music Lesson at Professional Mode (malapit na).
- **v2.5.1**: May larawan na ang link kapag shinare sa chat. Inayos ang nawawalang lyrics sa Baguhan mode kapag may chord ang melody.
- **v2.5**: Baguhan mode (isang staff, Do Re Mi sa bawat nota), at mas simpleng resulta.
- **v2.4**: hiwalay ang "Akin lang" (lihim, dagdag ng user) at "Para sa lahat" (kasama sa app).
- **v2.3**: naka-save sa account ang mga kanta at score (Cloud Firestore), kaya kita sa kahit anong device.
- **v2.2**: bagong score: Tono 50%, Tiyempo 25%, Haba 25%. Nakikita kung nauna, huli, kulang, o sobra ang nota.
- **v2.1**: 13 kanta na mapipili. Login muna bago ang buong app; Twinkle lang ang masusubukan ng hindi naka-login.
- **v2.0**: bagong itsura (maroon na leather) at hiwalay na mga pahina: login, home, mga kanta (hanap at ayos), kanta, resulta, bawat nota, progreso, account. Kusang nase-save ang score.
- **v1.5**: pagbasa ng photo ng sheet (nota at lyrics), upload ng MusicXML, account, intro na 16 bilang, mas buong tunog ng piano.
- **v1**: Twinkle Twinkle, mic, score, at report.

## Patakbuhin sa sariling computer

```
python3 -m http.server 8000
```

Buksan ang http://localhost:8000. Huwag i-double click ang `index.html`: hindi maglo-load ang piano.

Bago magsimula, tinutugtog ng piano ang huling linya ng kanta (16 bilang, o 8) para makuha ang tono at bilis. Puwedeng palitan ng bilang lang.

## Laman

- `index.html`: mga pahina. `style.css`: itsura. `leather.jpg`: sariling gawang texture. Walang build step, walang server.
- `app.js`: laro at mga pahina (guhit, tugtog, mic, score, report, mga kanta).
- `rate.js`: bilang ng score. Numero lang ang tinitingnan: oras, tono, at lakas.
- `score.js`: tagabasa ng MusicXML. Eksaktong nota at oras, isinusulat nang buo ang repeat, D.C., at D.S.
- `account.js`: login at account (Firebase Authentication).
- `cloud.js`: pag-save sa account. `firestore.rules`: kopya ng rules na naka-paste sa Firebase Console.
- `firebase-config.js`: Firebase project. Habang `null`, nakatago ang account button.
- `scan/`: pagbasa ng photo, sa browser mismo. `reader.py` at `lyrics.js` ang sariling code; `homr.zip` ang homr na walang binago; `models/` ang AI models nito. Kailangan ng headers sa `vercel.json`.
- `songs/`: mga kantang kasama (katutubo o malaya nang gamitin), sariling simpleng areglo ng piano. Idagdag sa `BOOK` ng `app.js` ang bago.
- `piano/`: recording ng piano, isang file bawat 3 semitone. Pangalan ng file = MIDI number.

## I-publish

Static site ito. Sa GitHub Pages: Settings > Pages > Deploy from a branch > `main`, `/ (root)`.
Kailangan ng HTTPS para gumana ang mic. HTTPS na ang GitHub Pages.

## Patakaran sa mga kanta

1. **Para sa lahat:** nasa `songs/`. Lumang awit lang na malaya nang gamitin, at sinuri muna bago idagdag.
2. **Akin lang:** ang upload o kuha ng user. Lihim. Hindi inilalagay sa repo, sa `songs/`, o sa listahan ng iba, at hindi binabanggit ang pamagat sa code, commit, o README.
3. Hindi inililipat ang kanta mula "Akin lang" papuntang "Para sa lahat" maliban kung ang may-ari mismo ang nagsabi at malaya itong gamitin.

## Privacy

Sa browser lang binabasa ang boses. Walang ina-upload o nire-record. Pagkatapos kumanta, tono, oras, at score lang ang itinatago (huling 40 bawat kanta). Kapag naka-login, naka-save din ito at ang mga dagdag na kanta sa account ng user (Cloud Firestore), at siya lang ang makakabasa. Sa device din binabasa ang photo ng sheet. Kapag hindi naka-login, nasa browser lang ang lahat.
Kung gagawa ng account: pangalan at email ang itinatago, sa Firebase Authentication. Hindi nakikita ng app ang password. Kapag binura ang account, kasamang nabubura ang mga kanta at score.

## Credits

- Piano: [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3) ni Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Velocity 12, isang channel bawat nota, pinaikli at pinantay ang lakas.
- Music symbols: hango sa [Bravura](https://github.com/steinbergmedia/bravura) ng Steinberg, SIL Open Font License 1.1.
- Guhit ng uploaded sheet: [Verovio](https://www.verovio.org), LGPL-3.0, naka-load mula sa jsDelivr.
- Pagbasa ng photo: [homr](https://github.com/liebharc/homr) (commit 196e9a6), AGPL-3.0 na may app permission. Model weights: homr contributors, CC BY-SA 4.0; ginawang float16 ang encoder, segnet, at maliliit na models. Pinatatakbo ng Pyodide at onnxruntime-web.
- Pagbasa ng lyrics: [Tesseract.js](https://github.com/naptha/tesseract.js), Apache-2.0.
- Fonts: Baloo 2 at Old Standard TT, mula sa Google Fonts.
