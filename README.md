# Wordduel

A two-player word game for phones. Play it at https://wordduel.vasukiworks.com.

![Home screen, a word being swiped, and the final scorecard](docs/screenshots.png)

You and a friend get the same three 4×4 boards. Each round lasts 90 seconds, and you each play it whenever you have time. Swipe across touching letters to make words. When you've both finished all three rounds, the scorecard shows who won.

## How to play

Pick a username, tap Play against someone and enter your friend's username. They accept the game from their home screen. Play solo gives you a single board against a bot (easy, medium, hard or extra hard), or no opponent at all. Bots play at a human pace, make mistakes, and show each find's length and points as you play. Every round they also draw random powers, such as hiding letters, freezing tiles or stealing points. Harder bots play better and bring more and nastier powers. A word of five letters or more breaks the active power, and six or more also stuns the bot for five seconds.

- Words need at least 3 letters. Tiles must touch, diagonals count, and you can't use a tile twice in one word.
- Points depend on length: 10 for 3 letters, 20 for 4, 40 for 5, 60 for 6, 90 for 7, 120 for 8, and 40 more for each letter after that.
- A word that crosses a 2× or 3× tile gets multiplied. Crossing both stacks them.
- Finding the same word as your opponent doesn't cost you anything. Both of you get the full points.
- Whoever wins more of the three rounds wins the match. If you win the same number of rounds, the higher total score wins.
- After round 3 the scorecard opens. If your opponent hasn't finished, it updates when they do.
- Either player can cancel an unfinished game from its screen. It disappears for both of you and nobody wins.
- Rematch starts a new match with new boards against the same person. You only get one rematch per match, even if you both tap it.

Each round result shows how many words were on the board, the most points you could have scored, your accuracy, your longest word, and common words you missed.

## Run it on your home network

You need Node 20 or newer. The server has no dependencies.

```sh
git clone https://github.com/samratjha96/wordduel.git
cd wordduel
PORT=5121 node server/node.js
```

The server prints a `phones:` URL such as `http://192.168.1.20:5121`. Open it on two phones connected to the same Wi-Fi. Games are saved to `data/db.json`, so they're still there after a restart.

## Deploy to Cloudflare

The Cloudflare version runs the same API inside a single Durable Object that stores games in SQLite. Workers Static Assets serves the `public/` folder. It fits within the Workers free plan.

```sh
npm install
npx wrangler login
npx wrangler deploy
```

To try the Cloudflare build locally first, run `npx wrangler dev`.

## How it's built

| Path | What it does |
| --- | --- |
| `public/` | The phone app. `game.js` generates boards, finds every word on them, and scores words. |
| `public/words.txt` | The dictionary. Common words come first, then a `--` line, then the rest. |
| `server/api.js` | The JSON API that both servers share. It checks every swiped path against the board and the dictionary before scoring it. |
| `server/node.js` | The home-network server. It serves the app and the API and saves games to `data/db.json`. |
| `worker/index.js` | The Cloudflare Worker and its `Game` Durable Object. |

The dictionary combines [word-list](https://github.com/sindresorhus/word-list) (MIT) with [ENABLE](https://github.com/dolph/dictionary/blob/master/enable1.txt) (public domain), about 274k words in all. Words that appear in [SCOWL](http://wordlist.aspell.net/) size 50 or below count as common. A board needs enough common words before the game uses it. See `public/words.LICENSE.txt`.
