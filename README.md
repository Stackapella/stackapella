<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/icons/readme/banner-dark.jpg">
  <img src="web/icons/readme/banner-light.jpg" width="100%" alt="Stackapella: Harmony, made by you. Learn a part with a guide voice, then stack your own voices, exactly in time. Beside the words, Sing with a line of Amazing Grace lit, and the studio recording the Tenor.">
</picture>
</p>

# Stackapella

Stackapella is a web app for singing harmony on your own. You learn a part with a guide voice, then
record every part of a song yourself, one voice at a time, and hear them come together. Try it at
[stackapella.com](https://stackapella.com/?ref=github).

<table>
<tr>
<td width="50%">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/icons/readme/sing-dark.jpg">
  <img src="web/icons/readme/sing-light.jpg" width="100%" alt="Sing on a bigger screen: your turn on a line of Amazing Grace, the note to sing now, and your voice as a red line over the notes.">
</picture>
<p align="center"><b>See your voice on the notes as you sing</b></p>
</td>
<td width="50%">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/icons/readme/studio-dark.jpg">
  <img src="web/icons/readme/studio-light.jpg" width="100%" alt="The studio: Soprano and Alto recorded and stacked in time, with the Tenor ready to record.">
</picture>
<p align="center"><b>Record every part, exactly in time</b></p>
</td>
</tr>
<tr>
<td width="50%">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/icons/readme/course-dark.jpg">
  <img src="web/icons/readme/course-light.jpg" width="100%" alt="The free course: the next lesson with its unit's lessons on a path, and a lesson's end with two stars and what's next.">
</picture>
<p align="center"><b>A free course to four-part harmony</b></p>
</td>
<td width="50%">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/icons/readme/looks-dark.jpg">
  <img src="web/icons/readme/looks-light.jpg" width="100%" alt="The app's home by day and by night: Learn to sing harmony, one part at a time, with the four parts of Amazing Grace.">
</picture>
<p align="center"><b>Painted by day and by night</b></p>
</td>
</tr>
</table>

- Learn a part by ear from a guide voice, then sing it on your own while the other parts play.
- Record each part over the ones before, lined up exactly in time, and share the whole song.
- A free course from your first note to four-part harmony, and short courses on skills and styles.
- Practice tracks and choir groups for choirs.
- Light and dark, both painted, with stars and badges you can turn off.

The server is Laravel and MySQL. The app is Vue loaded from a CDN, with no npm and no build step.
Recording uses Web Audio and an AudioWorklet, with every part scheduled on the audio clock, and your
pitch is tracked on your device.

## Running it

To run your own copy, start at [stackapella.com/selfhost](https://stackapella.com/selfhost).
[DEVELOPING.md](DEVELOPING.md) has the full setup, for an install or for working on the code.

## Licence

The code is under the Attribution Assurance License ([LICENSE](LICENSE)). The songs, courses,
guides, help and screenshots are under CC BY-SA 4.0 ([CONTENT-LICENSE](CONTENT-LICENSE)). The
Stackapella name and logo are covered by neither: see [TRADEMARK.md](TRADEMARK.md). More at
[stackapella.com/open-source](https://stackapella.com/open-source).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).
