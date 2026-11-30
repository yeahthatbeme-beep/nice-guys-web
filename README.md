# Nice Guys Bag Tag Tracker (web)

The web version of the Nice Guys Bag Tag Tracker disc golf app, for iPhone and any browser.
It shares accounts, clubs, tags and challenges with the Android app through Firebase.

No build step: plain ES modules, Preact + htm from a CDN. Served by GitHub Pages.

- `js/logic.js`: tag redistribution, challenge rules and stats (same as the Android app)
- `js/repo.js`: all Firebase reads and writes
- `test/`: `node --test test/logic.test.mjs`
