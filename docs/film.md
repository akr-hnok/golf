# A film of a real round

A tool for the console that turns a round you have played on one of the courses into a film. You write the scorecard, show on a map where each ball lay, and get a video file. It is not a part of the game, and nothing leaves your computer.

## What you need

- Node 22 or newer, Google Chrome, and [ffmpeg](https://ffmpeg.org).
- A computer with a graphics card. It works without one, but very slowly.
- Once: `npm ci --prefix test`

## Make one

```bash
node tools/film.js
```

A page opens in your browser with the rounds you have saved. Open one of them, or choose **New round**. Everything you do is saved at once, so you can stop and go on another day.

The tool names the file itself after the date, the course and the player, such as `rounds/2026-07-04-ronneby-anna.json`. If you change one of them, the file gets a new name and its films follow, but not while the round is being filmed. You can also name a file yourself, with `node tools/film.js my-round.json`. Such a name is never changed.

1. **Scorecard.** Choose the course and tee, and write your score, putts and penalties. The score says how many balls there are to place on each hole: a 5 with one penalty is four shots, and the last one ends in the hole. Holes without a score are not in the film.
2. **Balls on the map.** All balls and clubs are suggested from what the card says. The pale ones are suggestions. Drag the flag to where it was first, as the putts follow it, and then the balls that are wrong, beginning with the first. The suggestions after a ball that you move are worked out again from there, but a ball that you have placed never moves. You can also click where a shot ended, and click on a pale ball to say that it is right. When all is well, choose **Looks right**. A hole with pale balls is not in the film before that.

   The card doesn't say which shot cost a penalty. Place its ball where it went. In water or out of bounds it gets its penalty by itself, otherwise tick **Penalty** in the list. Then click where you dropped, or choose **I hit again from the same place**. The yellow dot is the drop, and can be dragged. As many penalties must be marked as the card says, or the hole is left out of the film. If the card has too few, the page offers to add them. The score stays the same, so there is one shot less to place for each. Use the mouse wheel to come closer.

   Beside the club you can choose how the ball flew. **Draw**, **Fade**, **Low** and **High** are meant, and **Hook**, **Slice** and **Topped** are missed. The ball still ends where you put it, so a hook starts to the right of there and curls back. The map shows the way it takes. **Usual flight** is as straight as the trees allow. Putts and chips have no shape.
3. **The film.** **Quick preview** makes a small one with little detail, to see that all is well. Then choose the size, the pictures a second, the detail and whether a line follows the ball on tee shots, and make the real one. The page remembers what you chose. When the film is ready you can watch it on the page. If a large one doesn't run smoothly there, open its file in a video player.

You can also make the film without the page, for example over night:

```bash
node tools/film.js make
```

This films the round you changed last. To film another one, write its file before `make`.

| Option | |
| --- | --- |
| `--size 3840x2160` | The size of the picture |
| `--fps 60` | Pictures a second: 24, 25, 30, 50 or 60 |
| `--fine 2` | How finely each picture is drawn, 1 to 4. 2 makes it from at least 4 samples, 3 from 9 and 4 from 16. Higher gives smoother edges and shadows, and takes longer. If the browser gives up, take a smaller `--size` |
| `--tracer none` | `tee` draws a thin line after the ball on tee shots, as on television. It is gone when the camera changes |
| `--crf 14` | How little the video is packed: 0 is without any loss, and higher is smaller |
| `--holes 1,4-6` | Only these holes |
| `--out film.mp4` | The name of the film. Without it, it lies beside the round. The name says the size and the pictures a second if they are not the usual ones, such as `-1920x1080-30.mp4` |
| `--small` | A quick one in 1280 x 720 |

What stands in the table is what you get without options. Size, pictures a second, detail (`--fine`) and the line after the ball (`--tracer`) can also be chosen on the page. Set `CHROME` or `FFMPEG` if those programs are somewhere unusual, and `SOFT=1` to draw without the graphics card.

Each hole is filmed to a file of its own in a folder beside the round, whose name ends in `.parts`. If you stop the tool, or change one hole, only what is missing is filmed the next time. If you change a score, the holes after it are filmed again too, as the picture shows how you stand. When a film of the whole round is ready, older versions of its holes in the same size and quality are deleted. You can delete the folder when you need no more films of the round.

Rounds saved in the folder `rounds` are left out of git, as the repository is public and a round has your name in it.

## What you see

Each hole begins with all of it from high above the player, and its number, par, index and length in the middle of the picture. Then the camera comes down behind the player, a little to the right, and the tee shot is filmed from there until the ball comes down. The camera is wide for the swing and then zooms in after the ball, but stays wide if you have chosen a line after it. So are the other shots, but putts are seen from the front. A longer shot is caught by a camera in a tower, which is zoomed in on the ball in the air and opens up as it comes down, as on television. There is one tower by the green, and one on each side of the fairway where long shots come down. They stand in the same places for all of the hole, and the one that sees the ball best is used. If none of them does, a camera on the ground takes over. A chip or a pitch close to the green is filmed from the tower from beginning to end, if the player can be seen from there.

A shot that cost a penalty ends with a sign that says why. Nothing is in slow motion.

For each shot the tool tries many places for the camera, and takes the one that sees the most of the ball with the fewest trees in the way.

## How it looks

A game has to draw 60 pictures a second. A film doesn't, so it draws the same courses and players in a slower and better way:

- **Shadows** come from every tree on the hole and get softer the farther they fall.
- **Light** shines through leaves and grass, shows in the air between the trees, and glows around what is very bright.
- **Materials** are rough or smooth as in real life. Clubs, balls and windows mirror the sky, and ponds mirror all that is around them.
- **Grass** is real blades wherever the camera sees the ground, from the green to the woods. They are fine and close together near the camera, and wider and fewer farther off. Each has the colour of the ground where it stands, and bends in the wind.
- **Clouds and leaves** are finer, and conifers have real branches. Sand, water, turf and leaves fly in thousands of grains.
- **Motion blur** is as in a camera whose shutter is open for half of the time. Each picture is the mean of 4 samples or more, and up to 24 when a club or the camera moves fast.
- **Colours** are set at the end, as for a real film. The greens are calmer than in the game.
- **The ball** shines a little when it is high up, so that it can be followed against the clouds. It is as large as it really is, also far away, and the cameras zoom in to show it.

The game itself looks as before. With two graphics cards on Linux, the one from Nvidia is used.

## What is real and what is not

- Every ball starts and ends where you put it. How it got there is worked out: the tool looks for a swing with your club that ends in the right place, with the flight, bounce and roll of the game, and stays out of the trees if it can.
- When no swing ends exactly there, the end of the flight is moved the last bit. That is mostly a few centimetres.
- A shot that went much too short for its club becomes a topped one, low along the ground, unless you have chosen another shape for it.
- If the ball can't get there with the shape you chose, it flies as usual, and the page says so. The player is right-handed, so a draw and a hook bend to the left.
- There is no wind in the shots, and the tees are where the game has them.
- Hybrids, a 7 wood and a 2 iron are hit with the game's closest club, but have their own name in the film.

## How it works

- `tools/film.js`: the commands, a small server for this computer only, and ffmpeg
- `tools/film/round.js`: what is in the file of a round, and the balls and clubs that are suggested
- `tools/film/shots.js`: finds the shots
- `tools/film/cameras.js`: finds places for the cameras, where the ball can be seen and trees are not in the way
- `tools/film/look.js`: how the film is drawn, on top of the game's own `js/scene.js`. It changes some of the shaders there, and stops with an error if they no longer fit
- `tools/film/page.html`, `tools/film/page.js` and `tools/film/page.css`: the page with the scorecard and the map
- `tools/film/screen.js`: runs inside the real game in a hidden browser, on a clock of its own. It draws one picture at a time and sends it, unpacked, to ffmpeg, so the film runs evenly however slow the computer is. Afterwards it makes the sound

Places are saved in the course's own metres, so a round still fits if the map of the course gets better.
