# Number Factory

A daily wiring puzzle for Reddit. Every day a sleepy cat machine drops one number, and a customer's basket wants a different one. Drag noodle blocks onto the mat, wire their dots together, and press **COOK** to watch your number travel through the machine. Serve the order with as few coins as you can.

Built with Devvit Web for Reddit's Game of the Day Hackathon.

## How to play

1. **Read the order.** The cat machine on the left shows the start number. The order slip above the basket shows the number the customer wants.
2. **Take blocks from the pantry.** Drag a block from the shelf at the bottom onto the mat. Each block costs $1, and the coins next to the pantry show how many you have left. The shelf never runs out of a block type.
3. **Wire it up.** Drag from a pink dot (a block's output) to the white dot on another block's left side (its input). Start from the cat machine and finish at the basket. Tap a wire to cut it. Drag a block back to the pantry, onto TRASH, or double-tap it to throw it away.
4. **Cook.** Press **COOK**. The number rides the wires, and every block changes it. If the basket gets exactly the order, you win.

### The blocks

| Block | What it does |
| --- | --- |
| `+n` ADD | adds n |
| `−n` TAKE | takes away n |
| `×n` DOUBLE / TRIPLE | multiplies by n |
| `÷n` HALVE / SPLIT | divides by n, rounding down |
| `x²` SQUARE | multiplies the number by itself |
| `x³` CUBE | multiplies the number by itself twice |
| `√` ROOT | square root, rounded down |
| `Σ` DIGITS | adds up the digits, so 123 becomes 6 |
| `%n` LEFTOVER | what is left after dividing by n |
| `&n` STICK ON | writes the digit n on the end, so 12 becomes 125 |
| `⇄` FLIP | reverses the digits, so 12 becomes 21 |
| `>n` / `<n` CHECK | sends the number out of its **green** dot if it is more (or less) than n, and its **red** dot if not |
| `2?` EVEN? | green if the number is even, red if odd |

Wire a check's dot back to an earlier block to make a loop: "keep doubling until it is more than 20, then take 3".

### Scoring

- **Par** is the fewest blocks that can serve the order. A search over every possible machine proves it for each order.
- At par you get three bowls, one coin over gets two, anything else that serves the order gets one.
- **The leaderboard** ranks by fewest blocks first, then by time. The clock starts when you open the kitchen and is kept by the server.
- Stuck? **HINT** shows which blocks the par recipe uses, but not how to wire them. Hinted bowls rank below unhinted bowls with the same blocks.

If something goes wrong, the game tells you why: the wrong number arrived, a dot was left unwired and the number spilled, or a loop never ended and the pot boiled over.

## The daily loop

- **A new order every day** at 00:00 UTC, posted to the subreddit automatically as its own post. Each post is one day's order, so scrolling the subreddit gives you the archive.
- **A weekly difficulty curve.** Monday is a two-block warm-up. Mid-week brings bigger recipes and loop days. The weekend is the Chef's Special, with four-block recipes that need a loop.
- **Streaks.** Serve today's order on consecutive days to grow your 🔥 streak. Old orders can still be played and ranked, but only today's order counts toward the streak.
- **Results card.** When you serve the order you see your bowls, your rank, your streak, how many chefs hit par, a chart of what everyone spent, the top chefs, and a countdown to the next order.

## Community features

- **Challenge friends.** Posts a new post as you: "u/you turned 2 into 49 with 3 blocks in 1:05. Can you beat it?". Everyone who opens it plays the same order, sees your score in the header, and learns at the end whether they beat you.
- **Comment my bowl.** Posts a result comment as you, with your blocks, time and your recipe behind a spoiler tag.
- **Share.** Opens the native share sheet with a short brag and a link to the post.
- **Level maker.** Pick a start, a goal, up to five blocks and a coin limit. The maker searches every machine to prove the par as you edit, lets you test-play the level, then publishes it as its own post by you. Player levels get their own leaderboard. Five levels per player per day.
- Every post to Reddit only happens when you press its button.
- **Daily recap.** Each new order's post opens with a comment recapping yesterday: how many chefs served it, what share hit par, and the podium.
- **Chef flair.** Opt in to a subreddit flair that shows your streak.
- **Join for tomorrow.** Subscribe to the community from the results card.
- **Practice kitchen.** Six hand-made orders teach every idea once: wiring, reusing a block type, checks and loops, squaring, overshooting and trimming, and two loops in a row.

## First-time players

New players get a guided first machine: the next thing to touch pulses (a pantry block, then the cat's dot, then the basket, then COOK), and a single line at the bottom says what to do. Nothing has to be read before playing. The **?** button explains the rules and lists the blocks in today's pantry.

## For moderators

- Installing the app posts today's order right away.
- A scheduler checks every hour and posts the day's order if it is not up yet, so a missed run fixes itself.
- The subreddit menu has **Number Factory: post today's order** to post it by hand.

## Technical notes

- **Stack:** Devvit Web, TypeScript, Vite, Hono on the server, Redis for scores and streaks. No UI framework. The board is hand-drawn SVG, and the fonts (Gaegu, Pixelify Sans, both OFL) ship with the app.
- **Fair scores:** the client and the server share one simulation engine (`src/shared/engine.ts`). The server replays every submitted machine before it accepts a score.
- **Order bank:** `tools/gen-puzzles.ts` builds 400 days of orders offline. For each candidate pantry it tries every machine of up to four blocks, with every mix of block types and every way to wire them. It then picks a target whose cheapest machine matches that weekday's par. Loop days only accept targets that no loop-free machine can reach at par. Run it with `node --experimental-strip-types tools/gen-puzzles.ts 400`.
- **Layouts:** the board picks a wide or a tall layout, whichever draws it larger in the space available, so it fits phones, tablets, desktop and the inline feed card.
- **Accessibility:** high-contrast plum outlines, text labels on every block, live status messages for screen readers, a sound toggle, and support for reduced motion.

## Development

```sh
npm install
npm run dev        # devvit playtest
npm run build
npm run deploy     # type-check, lint, devvit upload
```
