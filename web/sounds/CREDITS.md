# The app's sounds

Five short sounds, picked by Hillel from an audition on 2026-10-28. Each is CC0 (public domain:
no credit needed; given here for provenance). Trimmed to 1.5 s at most, faded out, mono MP3.

| File | Plays when | Source | Author | Licence |
|---|---|---|---|---|
| `stars-3.mp3` | a lesson's three stars land | "glissando_celesta", https://freesound.org/people/HappyPizzaBread/sounds/823181/ | HappyPizzaBread | CC0 1.0 |
| `stars-2.mp3` | two stars land | "GASP_Chimes_Success_4", https://freesound.org/people/Rob_Marion/sounds/541985/ | Rob_Marion | CC0 1.0 |
| `stars-1.mp3` | one star lands | "harp glissando", https://freesound.org/people/PhonosUPF/sounds/490831/ | PhonosUPF | CC0 1.0 |
| `mic-ready.mp3` | the mic is heard for the first time, or comes good | "confirmation_001", Interface Sounds, https://kenney.nl/assets/interface-sounds | Kenney | CC0 1.0 |
| `special.mp3` | a badge, a level, a unit or the course done, a streak, a first song with every part | "Positive Sound", https://opengameart.org/content/positive-sound | EZduzziteh | CC0 1.0 |

Each licence was read on the sound's own page (Freesound, OpenGameArt) or in the pack's
License.txt (Kenney). To swap one (Hillel is least sure of `stars-1.mp3`), replace the file and
its row; js/sounds.js names the files.

## Birds, in Fly the Song

Six short cuts of one recording of an English morning (Hillel, 2026-12-22: "lets also use the birdsong as sound effects in the
game"): "Dawn chorus - Hampshire countryside Springtime", https://freesound.org/people/richwise/sounds/466242/, by richwise, CC0 1.0
(read on its page, 2026-12-22). Real birds, never made by a computer. Each cut is kept to the birds' own pitches, with the hush between
their notes turned down, mono MP3; no aircraft is in them, and no voice. js/flight-birds.js names the files and says when each may sing.

| File | What it is | Where in the recording |
|---|---|---|
| `bird-trill.mp3` | the end of a wren's song | 8:58.7, 1.0 s |
| `bird-reply.mp3` | the end of another's, with a bird under it | 6:43.8, 1.0 s |
| `bird-chatter.mp3` | three calls, and others answering | 9:38.1, 1.7 s |
| `bird-far.mp3` | a blackbird, fields away | 1:37.2, 4.8 s |
| `bird-call.mp3` | two notes, up | 2:18.9, 1.3 s |
| `bird-wren.mp3` | a wren's whole song, near | 1:42.8, 4.9 s |

`bird-trill.mp3` and `bird-reply.mp3` may sound while a mic is open (on headphones, in a rest), because the pitch reader hears no
voice in them at any loudness. tests/flight-birds.test.js holds them to it: one swapped in their place must pass too.
