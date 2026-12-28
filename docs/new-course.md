# Research a new course

How to go from the name of a golf club to a course that can be played. Each step ends with a check. Stop there until it holds, as a mistake costs more the later it is found. The commands and settings of the builder are in [building a course](../tools/README.md).

## Before you begin

Only use what may be used:

- **Open data**, with the credit it asks for: OpenStreetMap, Overture, Copernicus, the tree map and Lantmäteriet's map. All are credited in the [README](../README.md#data-credits). A new source needs a new line there.
- **Facts from the club**: pars, lengths, indexes, the order of the holes, local rules. The club's drawings and photos, and those of guide sites such as Caddee, belong to them. Look at them to understand a hole, but never put them in the repository. Leave a site alone if its rules or `robots.txt` say no.
- **The aerial photo** is for tracing shapes by eye. Check the terms before you use it for anything else, and don't put the photo in the repository.

Say who you are to the servers with a plain name such as `golf-course-survey/1.0`, without personal details, and fetch a few pictures at a time.

## 1. Is it worth it?

Find the course on [OpenStreetMap](https://www.openstreetmap.org), and see what is drawn: greens, fairways, tees, bunkers, water, lines of play and the club's boundary. This decides how much work it is:

| The map has | Then | Like |
| --- | --- | --- |
| Nearly everything | Mostly settings | Möre |
| Some holes, or an older layout | Trace what is missing or wrong | Sölvesborg, Ronneby |
| Only the boundary | Trace every green, fairway, bunker and pond | Olofström |

Look for a sign that the course is being rebuilt or has a temporary layout. The club's news usually tells.

**Check:** 18 holes, a scorecard you can find, and an aerial photo where you can see the greens.

## 2. The card and the holes

Use the club's own scorecard and course guide, the newest there is. Other sites often disagree with each other, and may have old lengths. Note for each hole: par, index, the length from each tee, and what the guide shows of out of bounds, ditches, walls and water. Read the local rules too, as they say what the boundary is. At Karlshamn it is a paved road.

Then match every hole to its place on the ground, with the guide beside the photo. **Don't trust the hole numbers on the map.** Möre had an older order, and Sölvesborg's 14th was a hole that is no longer played.

**Check:** the pars add up to the par of the course, every index from 1 to 18 is there once, and you can point at the tee and the green of every hole.

## 3. The area

Make a folder in `tools` with the name of the course, and in it a `config.py`. Copy one that is like yours, such as `tools/more/config.py`, and change the origin `LA,LO` to the middle of the course. `HX` and `HY` are half the width and height in metres. They must be multiples of 5. `BBOX` is the same area in degrees: west, south, east, north, with a little to spare.

Leave at least 50 metres outside the outermost green and tee. Leråkra was put aside when its 11th green turned out to lie outside.

Then fetch the data. Do this in an empty work folder outside the repository, with `tools` being the path to the folder here:

```bash
python3 -m venv env && env/bin/pip install numpy scipy pillow rasterio shapely requests pyarrow
env/bin/python tools/course.py more fetch
```

**Check:** `osm.xml`, `dem.npy`, `chm.npy` and `o_bld.json` are there. The houses take a couple of minutes, and their server sometimes hangs up. Then run only that part again: `tools/course.py more fetch houses`.

## 4. The photo

This draws the aerial photo with a grid in the course's own metres and the shapes from the map on top. The four numbers are west, south, east and north, and the last is pixels per metre:

```bash
env/bin/python tools/look.py more photo -870 -600 870 600 1
env/bin/python tools/look.py more photo -120 -180 220 60 5
```

Begin with the whole course, and then go close to each hole. It also lists the number of each shape. Look for:

- shapes that are missing: trace them into `DRAWN`, with corners read off the grid
- shapes that are wrong: put their numbers in `DROP`. Twelve of Möre's bunkers were grass or ponds in the photo
- something new since the map was drawn: trace it, and give the hole its line in `LINES`
- small ponds and ditches, which the map often lacks

A line of play begins at the back tee, bends where the fairway does, and ends in the middle of the green.

**Check:** the length of every line is close to the card's length from the back tee.

## 5. The heights

The satellite's heights see treetops as ground, which once made a hill at Nicklastorp twice as steep as it is. So the ground follows the 5 m height lines on Lantmäteriet's map. The satellite only fills in small bumps, in the open.

```bash
env/bin/python tools/look.py more lines
```

This finds the height lines, gives each a number in `lines.png`, and guesses in `lines.txt` how high each one is. The guess is often wrong near trees, so go through the list with the picture:

- Begin with heights printed on the map. The next line is 5 metres up or down, or at the same height across a valley.
- Correct the height, and take away the question mark. A line with a question mark is not used.
- Write `-` for what is not a height line. Rivers, roads and paths are found too.
- A line that is missing can be added by hand to `contours.csv` afterwards.

```bash
env/bin/python tools/look.py more heights
```

Copy `contours.csv` to the folder of the course.

**By the sea or a river**, also make `sea.json`: a list of shapes, each a list of rings of points, the outer one first and then any islands. Copy the way it is done in `tools/solvesborg` for a sea, and in `tools/more` with `RIVER` for a river. The shore needs points in `contours.csv` too: 0.1 at the shore and -1.5 in the sea, or the river's own height. The flat land beside it often has no height lines, and then `FLOOR` keeps it from sinking below the water.

**Check:** no question marks are left, and the highest and lowest places are where the map says.

## 6. Build and read what it says

```bash
env/bin/python tools/course.py more build
```

| It says | It should be | If not |
| --- | --- | --- |
| `line 205 card 192` | Less than about 20 m apart | A wrong line, or the line begins at another tee. A new back tee may be missing on the map |
| `tee moved m [0, 0, 1, 1, 4]` | Small numbers | `own` means that no tee was found there, so one was made at the card's length. Look at the photo |
| `out of bounds crosses the line of play` | Never | Leave out the hole with `OOBHOLES`, or draw its boundary with `EDGE` or `OOBGAP` |
| `ground minus contours, 5 50 95 %` | Within about 1 m | A height line with the wrong height. Look for the place where the ground jumps |

**Check:** nothing in the right column is left that you can't explain.

## 7. Put it in the game

The name of its file, `OUT` in `config.py`, may only have the letters a to z, as the game doesn't hand out others. A new course is named in all these places:

- `tools/courses.js`, **last in the list**, as saved rounds know a course by its place. Then run `node tools/courses.js`
- `index.html`: a line with `rel="later"`, the credits at the bottom, and the number of courses in the description
- `js/menu.js`: the short line about it in `PLACES`, and its Swedish in `js/sv.js`. A course outside Blekinge also goes in `AWAY`, on the same line
- `js/words.js`, only if it belongs to the Blekinge Tour. Think twice, as tours that are going on have the old list
- `server/visits.html`, in the same place in the list
- `test/courses.js`, and one more `sim.js` run in `.github/workflows/ci.yml`
- [The courses](courses.md) with what is estimated, [the list of files](developing.md#the-files) and the [README](../README.md)

Then raise both versions, see [hosting](hosting.md#release-a-new-version).

**Check:** `node test/sim.js 3 10`, with the number of the course last, ends with "bad 0" and scores near par. `node test/courses.js`, `node test/swedish.js` and `node test/docs.js` pass.

## 8. Look at it, and ask someone who has played there

Fly over every hole in the game, with the eye beside the course, and hold it against the photo. Look at the water above all: low land that is flooded, a river without water, ponds with steps in them. All three have happened.

Then ask a member. The big oak on Nicklastorp's 4th, the bunker that is gone on its 7th and Sölvesborg's new 14th were all found by someone who had played there, and none of them was on the map. Good questions:

- Is any hole, green, tee or bunker new or gone?
- Which trees are in the way?
- Is the water at the right height, and are the hills as steep as you remember?

**Check:** what is estimated or simplified is written in [the courses](courses.md), so that nobody takes it for measured.
