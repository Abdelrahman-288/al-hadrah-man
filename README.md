# Al Hadrah Man

An original browser platformer. Play it at https://abdelrahman-288.github.io/al-hadrah-man/

- Run locally: `python -m http.server 8123`, then open http://localhost:8123
- Check that every level can be finished: `node test.js`
- Shared leaderboard: create a Firebase Realtime Database, paste in `database.rules.json` as its rules, and put its address in `config.js`. If levels change, update the score limit in the rules to the number `node test.js` prints.

3D rendering uses [three.js](https://threejs.org) (MIT, see `vendor/three.LICENSE`).
