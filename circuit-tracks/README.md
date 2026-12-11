# Circuit Tracks · Patch Library / Editor

Free browser tool for the **Novation Circuit Tracks**: understand how each patch is built, listen to it and measure it on the device, edit macros with templates, sort your synth collection into your own folders and subfolders (Bass → Subs, Drones, Groovy…, with proposals read from each patch's name and settings), build packs and save them as a single **.circuittrackspack for Components**, generate patterns and record them into the sequencer, and turn them into **full songs** (arrangement strategies, 8 patterns per track, guided recording, scene road map and song .mid).

*Herramienta gratuita para el Circuit Tracks. Interfaz en español e inglés.*

> Independent project, not affiliated with Novation or Focusrite. Novation, Circuit Tracks, Circuit Rhythm and Components are trademarks of Focusrite Audio Engineering Ltd.

## Use it
- Open `dist/Circuit_Tracks_Patch_Library_Editor_EN.html` (English) or `dist/Circuit_Tracks_Patch_Library_Editor.html` (Spanish) in **desktop Chrome or Edge**. Web MIDI (with SysEx) and folder access need a secure context (HTTPS or a local file).
- Import .syx, .zip, folders or a JSON backup, connect the Circuit Tracks by USB in *Device*.
- While listening, **Del** deletes a patch (to a bin, **Ctrl Z** undoes), **Alt 1–9** toggles quick tags and **?** lists every shortcut.
- One sound, one version: whatever you edit (octave, macros, parameters…) adds up in a single version per sound, the one that plays and gets exported; the original is always kept. Bulk corrections the tool isn't sure about wait as proposals.
- Every patch plays as if you pressed the Circuit's first pad with it loaded (middle C plus the patch's own keyboard octave), so you can move from one patch to the next and judge them on the same note. **−8va / +8va** change the patch and you hear it straight away; **▼ ▲** (**<** / **Shift <**) move what you play for the whole category, like the Circuit's buttons. The tool tells you when most patches of the same kind sound an octave higher or lower. **Esc** or moving to the next patch cuts the phrase at once.
- **Each patch has its own test phrase.** Pick any generator style for any patch (a pad with a melodic motif, a lead with sustained chords), a fixed or captured phrase or one of your patterns; it is remembered for that patch and the rest of the queue keeps its own. Scale, root, steps, how many notes, how long they last and swing are right there in Audition, **↻ Another variation** (**N**) works with any generated phrase, and *For all your Pads* makes it the default for that kind of patch.
- **Reviewed in one key.** **Enter** marks the patch reviewed (accepting the proposed folder if it has none yet) and moves on, in Audition and in the Library; **Shift Enter** sets it back to pending. The button is always in view, and the lists show ✓ on what you have reviewed.
- **Work on many at once.** *Select the N* (or **Ctrl A**) takes everything in the list with your filter; **Ctrl click** adds one, **Shift click** a range, **Esc** clears. With a selection: **✓ Reviewed**, **Suggested…** (each patch's suggested tags grouped by tag, the safest ticked, each tag only where it was suggested, all as one undoable change), **Tags…**, **Delete**, **⤓ Download** (a .zip of their .syx), **rate** them (★1–5, or keys **1–5**, **0** clears) and **♥** favourites, folder, **To a pack…** (a new pack with them, add them to one you have, or build one by pages) and *More…* (listen, compare the two, sort to disk only these, spreadsheet .csv, status, octave, collection).
- **Choose by rating**, like favourites: *★ Rating…* next to *★ Favourites* in the Library (5 stars, 4 or more… only 3, unrated), stars shown in the list, Audition queues and map highlights by rating, and a rating option in *Build pack* (favourites always go in).
- **Mono / Poly always at hand**: their own spot in Audition and in the patch card, **Alt M / Alt P**, one replaces the other.
- **Suggested tags**, each with its reason: from the patch's settings, compared with the patches of its kind in your library (*darker than 9 in 10 of your Basses*), from its name (slide → Glide, 303 → Acidic, reese, ebm) and from how you tag similar patches, your own invented tags included. Never two opposites at once, one tag per group of synonyms, nothing that nearly every patch of its kind would carry. **×** drops one for that sound, **Alt 0** adds the safest ones, and *Organise → Reanalyse → Suggested tags* reviews them across the whole library, tag by tag. Each kind of patch has its own quick tags (Glide, Short, Sub for basses; Slow attack, Lush for pads…) and the palette has a *Style* group (Acidic, Dub, Detroit, Industrial…).
- Acoustic measurement (the Circuit's audio output into an audio interface) is optional: turn it on in *Device* if you have that set up.
- **Live macros**: with a loop playing, turn the macros on the Circuit itself. The tool follows them, keeps takes you can go back to or A/B against what's saved (only the knobs that change are sent, the loop keeps playing), and saves the positions you like into the patch as its starting point, or as a new sound.
- **A pack in one file for Components** (*Packs → ⤓ For Components*): the 128 patches of the map in their order (each sound's current version), plus the 64 samples and 64 projects you choose, as one `.circuittrackspack`. In Components: *Packs → Upload Pack*. **Open Components pack…** turns a `.circuittrackspack` into a pack of the tool: its patches go into the library and the map keeps their order, with its samples and projects kept alongside. Samples can also come from another pack, a .zip or audio files (the number at the start of a file name picks the slot; anything not at 48 kHz · 16-bit · mono is converted by the browser), within the Circuit Tracks' 196.6 s, with ✕ to leave one out of a pack. Projects point to patch and sample slots by number: if you change what's in a slot a project uses, the tool tells you. The samples aren't in the JSON backup (it carries no audio).
- **Export** a patch straight away as a .syx (its current version or the original, with its pattern as .mid), or a selection as a .zip.
- Copy a patch's folder and tags (**Shift V**) and paste them onto the one you're listening to or onto a selection (**V**). Each patch shows the exact folder and file name *Sort on disk* will give it.
- Nothing is uploaded anywhere: your library lives in your browser (IndexedDB). Patches are only ever sent to the device's RAM, never to its flash. Download backups from *Data*.

## Build and test
- `npm test` — core tests (Node 20+)
- `npm run build` — writes both HTML files to `dist/` and checks that every Spanish string has an English translation (`tools/i18n/en.json`)
- `node tests/make-fixtures.mjs` — synthetic fixtures in `tests/out`
- `python3 tests/browser_test.py` and `python3 tests/<name>_ui.py [file]` for the rest (`ctpack`, `song`, `listen`, `phrase`, `phrasepick`, `livemacros`, `tagsuggest`, `review_voice`, `bulk`, `rating`, `attach`, `dock_palette`, `lab`, `mapsel`, `octave_tags`, `parity`, `quick`, `trash_keys`); `python3 tests/flows_ui.py tests/out` and `python3 tests/monkey_ui.py tests/out` — browser tests with a simulated Circuit Tracks (Playwright + Chrome)

## Configure for your website
Edit `src/site.json` and rebuild: brand name, site URL, Ko-fi, GitHub and issues links (empty links are hidden), licence, and the file names used by the language switch.

## Hardware notes
Pattern and song recording by MIDI clock and Drum/MIDI track recording over USB follow Novation's Programmer's Reference. Live macros need **CC Tx** on (Setup View, pad 28 lit orange; it is on by default). If something behaves differently on your unit, please open an issue.

## Credits
Protocol per Novation's Circuit Tracks Programmer's Reference. Components pack format (`.circuittrackspack`) per the notes of the open-source CircuitGM project (now part of RosettaGM). Fonts: Archivo, Barlow Condensed, JetBrains Mono (SIL OFL, see `licenses/`).
