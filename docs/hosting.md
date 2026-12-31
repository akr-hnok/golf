# Hosting

The game and the server are apart. Every push to `main` is tested by GitHub, and then the game is published on GitHub Pages. If the version in `server/package.json` is not out yet, the server is released too: an image, `ghcr.io/osbe/golf`, and a Helm chart, `oci://ghcr.io/osbe/charts/golf`, for ordinary computers and the Raspberry Pi. So a change to the game alone does not touch the servers. Flux can follow the chart and install new versions by itself. Games in progress are saved, and the players connect again after a few seconds.

The chart in `helm/golf` runs the server without admin rights, with files it can only read except for the saved games, and without access to the rest of the network. It expects Traefik, and a certificate in the secret named in `values.yaml`. The limits per address only work if Traefik passes on the visitor's real address.

**GitHub Pages.** The game is at https://osbe.github.io/golf/. `node tools/pages.js out` makes that folder: the files of the game, with the browser rules written into the page. It works on any web server that hands out files.

**The address of a server.** Whoever opens it in a browser is sent on to the game, which offers to connect there. So the address is all a friend needs, and an invitation in the link comes along. `GAME`, `game` in the chart, says where the game is, if not on GitHub Pages. The server also hands out a small `sw.js`, which removes the copy of the game that browsers saved when it was played from the server.

**A name and a password.** Anyone can run a server, and players add it under Multiplayer, Server. `NAME` is what they see that it is called. With `PASSWORD` only those who know it can play there. Choose a long one: wrong guesses are limited for each address, but not in total. In the chart they are `name` and `passwordSecret`, a Secret with the key `password`.

A server needs https, as a page with https may not talk to one without. The game may be opened from its page on GitHub, `osbe.github.io`, and from the address in `GAME`. To let in the game from other addresses, list them in `ALLOW`, or write `*` for all. No cookies are used, so another page can't act as a player.

With `PUSH=1` (`push: true` in the chart) players can turn on notifications of invitations. It is off by default, as it is the only thing that makes the server call out: over https, to the push services of Google, Mozilla, Apple and Microsoft. The chart then opens port 443 to the internet for the server, but still not to the home network or the cluster. The server makes its own key the first time and saves it in `push.json` in the data folder. If that file is lost, everyone gets notifications again after opening the game once.

The game and the server agree on a number for how they talk, `PROTO` in `js/net.js` and `server/server.js`. Raise both when an older game or server would no longer understand, and players are told that the versions don't match.

## Release a new version

Everything that is pushed to `main` goes live by itself, once the tests have passed on GitHub. So work on a branch, and:

1. When a file in `js` or `css` has changed, raise the version. This also gives each file its new mark, and `node test/version.js` fails if you forget:

   ```bash
   node tools/version.js
   ```

2. When the server, the `Dockerfile` or the chart has changed, also run this. It raises the version in `server/package.json`, and the new server is then released too:

   ```bash
   node tools/version.js server
   ```

3. Run [the tests](testing.md).
4. Merge to `main` and push. A few minutes later `api/hello` on the server shows the new number, and open games change to it by themselves.

## Keep an eye on it

**Visits.** `server/visits.js` counts who is playing right now, only in memory, and visitors, rounds begun and finished, the sites people came from, and how often a limit stopped someone. It also counts different players in a week and a month: the browser keeps the day of its last visit in `golf-seen` and says only whether it is new this week, this month or ever. The list of today's players is only in memory. It saves one line of totals a day for a year, and nothing that tells who it was. The owner sees them on a page with a secret link. This writes the link, on the Pi:

```bash
sudo kubectl -n production exec deploy/golf -- node server/visits.js
```

Anyone with the link can see the page. For a new link, remove `visits-key.txt` in the server's data folder and restart the server.

**Grafana.** With `METRICS=9100` the server also answers on that port, at `/metrics`, with numbers that Prometheus or VictoriaMetrics can collect. The Helm chart turns it on. It has no lock, so it is not in the ingress.

**Load.** `node tools/load.js 200` lets 200 players play online against a server on your own computer, and shows how quick it is. The server takes 300 connected players at most, see `LIMIT` in `server/server.js`.

## Backup

Every night at 03:20 the Pi copies everything the server has saved, online games, monthly tours, linked devices, rounds for films and the Clubhouse, to one file on the network disk (`server/backup.sh`, set up in `helm/golf`). The latest 30 are kept. To see how it went, or to make a copy right away:

```bash
kubectl -n production get cronjob,job
kubectl -n production create job --from=cronjob/golf-backup golf-backup-now && kubectl -n production logs -f job/golf-backup-now
```

`api/health` on the server says how many hours old the latest good copy is, so that a check from outside can warn when the backup, or the whole server, has stopped.

To restore, stop the server (`kubectl -n production scale deploy/golf --replicas=0`), empty the folder of the volume `golf-games` on the Pi, unpack the copy there with `tar -xzf`, and start it again with `--replicas=1`. The files must belong to user 1000.
