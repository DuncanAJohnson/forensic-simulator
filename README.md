# Forensic Simulator

Free forensic science simulations for high school classrooms, at
[forensicsimulator.com](https://forensicsimulator.com). For now the home page
(`/`) opens the Evidence Room. The fingerprint tools work at their own
addresses but aren't linked from it yet. A landing page that leads to every
tool is ready in `src/lib/components/Landing.svelte`: set `SHOW_LANDING_PAGE`
in `src/lib/site.ts` to `true` to make it the home page.

| Address | Who it's for | What it is |
| --- | --- | --- |
| `/` and `/evidence-room` | Students | **Evidence Room.** Pick a crime scene, find every piece of evidence in it, and choose how to package each item. The clock then jumps forward 24 and 72 hours so you can see what your choices did to it. At the end you get an integrity report you can print or save as a PDF and hand in. |
| `/fingerprint-lab` | Teachers | **Fingerprint Lab.** The teacher's list of activities, saved in their browser, plus four ready-made ones (`src/lib/fingerprint-lab/readyMade.ts`). Each can be shared as a link or QR code, tried as a student, or downloaded as a paper version (a zip of every print with its answer key, plus `answers.txt`). Backup downloads them all as one file. |
| `/fingerprint-lab/build` | Teachers | **Activity builder.** Add Classify, Minutiae and Compare questions (one known print or a lineup of suspects), see each question's prints, then save. `?id=` edits a saved activity; `?sample=` starts from a copy of a ready-made one. |
| `/fingerprint-lab/a#…` | Students | **An activity, from its student link.** Classify prints (marking cores and deltas and counting ridges), name or find minutiae, and compare a crime scene print with suspects, checking answers as you go, then print a practice report. The whole activity is packed into the part after `#` (see `src/lib/fingerprint-lab/link.ts`), so there's nothing to look up. Older links to `/fingerprint-lab#…` are sent on here. |
| `/fingerprint-generator` | Teachers | **Fingerprint Generator.** Make one fingerprint image of any loop, whorl or arch, as a whole print or a close-up, with an answer key, for worksheets and slides. |

There is no database and no sign-in. Everything a student sees comes from files
in this repository.

## Run it

```bash
bun install
bun run dev
```

Then open the site on port `8000`.

| Command | What it does |
| --- | --- |
| `bun run dev` | Runs the site while you work on it, reloading as you save |
| `bun run check` | Checks the code for mistakes |
| `bun run build` | Builds the finished site into `dist/`, one HTML file per page |
| `bun run test` | Runs the automated tests |
| `bun run preview` | Serves the built site |

## How fingerprints are made

Prints are drawn by the site itself, never taken from real people (see
`src/lib/fingerprints/`). Each print is rebuilt from a seed number, so the same
seed always gives exactly the same print:

1. **Ridge flow** (`orientation.ts`): cores and deltas set which way ridges run (arches use a rising hump instead)
   at every point, with a gentle arch over the fingertip.
2. **Ridges** (`ridges.ts`): random speckle is filtered again and again with a
   striped filter turned to the ridge flow until it becomes ridges. Ridge
   endings and forks appear naturally where ridges spread or squeeze.
3. **Answer key** (`minutiae.ts`, `ridgeCount.ts`): ridges are thinned to
   lines and traced to find and name every minutia, and the ridges between
   each core and delta are counted.
4. **Condition** (`condition.ts`): a messy print can be rotated, cut to a
   partial print or smudged. Cores, deltas and the lines ridges are counted
   along always stay in clear view, and minutiae that can't be seen are left
   out of the answer key. The finger is always grown upright and then turned,
   so every impression of one seed has the same minutiae; a second impression
   (`impression: 1`) gets its own smudges, cut and turn. Compare questions use
   it as the crime scene print.
5. **Image** (`render.ts`): ridges are inked onto a fingertip shape.

The tests in `src/lib/fingerprints/` check the minutiae finder and ridge counter
on small hand-drawn pictures, and check whole prints. One test pins a print
exactly: if it fails, a change has altered every print already shared.

## Evidence Room

### The three scenes

| Folder | Case | Items | The lesson it teaches |
| --- | --- | --- | --- |
| `riverside-apartment` | 24-071 | 8 | Wet and dry evidence in the same room |
| `woodland-trail` | 24-118 | 8 | Rain-soaked evidence, and a cast that must not crack |
| `abandoned-vehicle` | 24-153 | 8 | Sharp glass, fibres, and fumes that no bag can hold |

### How the files fit together

- **Pages** — `src/routes/`, one folder per address (`evidence-room/`, `about/`, `privacy/`), with the home page in `src/routes/+page.svelte` (the Evidence Room, or the landing page once `SHOW_LANDING_PAGE` is on)
- **The Evidence Room page** — `src/lib/evidence-room/EvidenceRoom.svelte`, shown at both `/` and `/evidence-room`
- **Pieces shared by every page** — `src/lib/components/` (top bar, footer, logo)
- **Scene content** — `static/scenes/<scene-id>/scene.json`, one file per scene
- **Scene pictures** — `static/scenes/<scene-id>/background.svg` and `objects/`
- **The list of scenes** — `static/scenes/index.json`
- **The packaging options** — `static/scenes/containers.json`
- **Evidence Room screens** — `src/lib/evidence-room/screens/` (choose, briefing, collect, timeline, report)
- **Evidence Room's own pieces** — `src/lib/evidence-room/components/`
- **Look and feel** — `src/routes/app.css` plus the `<style>` block in each component

### How to add a new crime scene

You need access to this repository to add a scene. Nothing here requires you to
write code — you are copying a folder and editing a text file.

1. **Pick a short id**, lowercase with dashes, e.g. `station-platform`.

2. **Copy an existing scene folder.** Duplicate
   `static/scenes/woodland-trail/` and rename the copy to your id.

3. **Replace the pictures.** Put your scene picture in `background.svg` (drawn
   to a 1600 × 900 rectangle) and one picture per item in `objects/`. Square
   pictures work best for items. SVG files are recommended because they stay
   sharp and print well, but PNGs also work — just make sure the file name in
   `scene.json` matches.

4. **Edit `scene.json`.** Change the wording at the top (title, case number,
   location, briefing), then write one entry per item. Each item needs:

   | Field | What it is |
   | --- | --- |
   | `id` | A short name, unique within the scene |
   | `number` | The label on the marker, e.g. `"01"` |
   | `name` | What the student sees it called |
   | `image` | The picture file, e.g. `"objects/keys.svg"` |
   | `alt` | A description of the picture for screen readers |
   | `description` | What the student reads when they examine it |
   | `x`, `y` | Where it sits on the picture — see below |
   | `correct` | The container that protects it |
   | `success` | Why the right choice worked |
   | `failure` | What went wrong, and why |
   | `conditionsIfCorrect` | Two labels: how it looks at 24 and 72 hours when packed correctly |
   | `conditionsIfWrong` | Two labels: how it looks at 24 and 72 hours when packed wrongly |

5. **Place each item.** `x` and `y` are percentages across and down the picture,
   so `"x": 50, "y": 50` is dead centre. Guess, save, look at the page, and
   nudge the numbers — the page reloads itself as you save. Keep `y` at 78 or
   less so the label does not disappear behind the evidence tape.

6. **Add your scene to the list.** Add one entry to
   `static/scenes/index.json` with the id, title, subtitle, location, case
   number, and a one-line blurb.

7. **Save and look.** If something is wrong, the page tells you which scene and
   which item to fix.

#### Choosing the right answer

The activity teaches four rules. Keep your answer key consistent with them:

- **Plastic bag** — small, dry items. Seals them in so nothing is lost.
- **Paper bag** — anything wet or damp, and anything biological. Lets it dry
  instead of growing mould and destroying the DNA.
- **Hard-sided container** — sharp, fragile, or crushable things. Stops the item
  damaging its packaging, its evidence, or the person carrying it.
- **Clean metal can** — fuels and other things that give off fumes. Vapour
  escapes any bag.

A scene only offers the containers listed in its `containers` field, so a scene
without anything volatile simply leaves out `"metal"`.

### Printing a report

At the end of a scene, use **Print / Save as PDF**. The navigation and buttons
are hidden automatically, and there is a space at the top for the student's name.

## Tech choices, and why

Recorded so they don't get "corrected" later:

- **SvelteKit, built to static files.** Evidence Room alone was four screens
  and needed no routing, so it started as a plain Svelte app. Once the site grew
  a landing page and the fingerprint tools, each needed its own address, so it
  moved to SvelteKit. Every page is built ahead of time into an HTML file, so
  there is still no server. The setup matches our balancing-nuclear-equations
  app.
- **Plain CSS, not Tailwind.** The forensic case-file look is a hand-built
  design system, and keeping it as ordinary CSS keeps it readable and printable.
- **No database.** Scene content is static, and students do not need accounts,
  so files in the repository are simpler and there is nothing to administer.
