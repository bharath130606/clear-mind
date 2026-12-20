# Clear Mind

A private place to sort out a thought, decide what to do, and compare what you expected with what happened. It runs entirely in your browser without a subscription, account, or AI service.

[Home](docs/home.png) · [Expectation vs reality](docs/comparison.png) · [Mobile review](docs/mobile-review.png)

## Start with one thought

- **Let it go** → **Clear without saving** removes your writing and returns to an empty input. Unsaved drafts live in memory only. Choose **Save as resolved** to keep a thought in History.
- **Help me think** lets you separate facts from assumptions. Open whichever questions help. Identify what you control, then choose **Take action** to save a next step. **Revisit later** schedules a review. **Save as open** keeps the thought without a deadline.
- **Track a prediction** works directly from Home. Only the prediction is required. Add a plan, a confidence estimate, a fear, hope or neutral classification, and a review date if useful. To track an assumption during reflection, select **Check what actually happens** when saving your next step. It stays on the same entry.

Open a Home review list or find an entry in **History**. You can review early. Review days follow your local calendar. “Later today” is ready on the day you save it. The app sends no background notifications and never decides the result for you.

Choose **Record outcome**, describe what happened if you want, then classify the result. **Still waiting** lets you reschedule. **Cannot determine** and **Did not attempt the action** close a prediction without counting it as confirmed. The comparison keeps your original prediction and confidence alongside the result. **Edit outcome** corrects a result. **Reopen** clears the result and its lesson.

### An example

You want to show a friend your project. You know the demo works. You assume they will laugh. Save “Send a short demo” as your next step and track the assumption as a likely fear. Your friend appreciates the project. Choose **Did not happen**, record their reaction and save your lesson as a reminder. The next time you hesitate to share a project, try **Have I faced this before?** and return to your draft.

Matching uses shared words, categories and linked reminders on this device. It shows up to three confirmed experiences. A match can be imperfect. Use manual search if needed.

**History** supports search, favorites, dates, categories and status filters. Use **New reminder** for an independent note or **Save as reminder** on an experience. Open a reminder to edit, favorite or delete it. Deleting an experience removes the link but keeps any separately saved reminder text. Use **Settings → Categories** to add, rename or remove categories.

## Read Insights

Each group uses its own confirmed predictions in the selected period, by local resolution date. Happened, partly happened and did not happen stay separate. Percentages round independently. Pending, unknown and unattempted outcomes and ordinary thoughts never enter these percentages. The strong-expectation summary appears after three confirmed predictions rated likely or almost certain within a group. Recurring categories require three entries.

Resolved situations include closed results marked unknown or unattempted. Pending counts, recurring categories and reminders use creation dates. These summaries describe only what you recorded. They cannot establish how often all your worries come true or diagnose anything.

## Privacy and ownership

Clear Mind stores saved entries in IndexedDB and mirrors preferences in namespaced localStorage. Its service worker caches only application files. The app never sends your writing to a server. **Discreet mode** hides previews and covers the screen when you switch away. Use the crossed eye to hide it immediately.

This is visual privacy only. Anyone with appropriate access to your browser profile can read local data. Other GitHub Pages projects on the same origin can also access storage. Separate storage names prevent accidental collisions and offer no security boundary. For stronger isolation, serve the app on a dedicated origin and protect your device and browser profile.

**Keep private backups.** Site-data clearing, browser eviction, private browsing or device loss can erase records. Use one tab for changes. A stale tab will ask you to reload before saving.

1. Choose **Settings → Data & backup → Export JSON**. Check your downloads. The timestamp records a download request. The size estimate uses the saved data serialized as JSON.
2. Store the unencrypted JSON somewhere safe. For a readable copy of one entry, open it and choose **Export text**.
3. To move between phone and laptop, transfer the JSON yourself. Each browser has independent data. There is no sync.
4. Choose **Import backup**, check the counts, and export the current collection first. **Replace all data** replaces entries, reminders, categories and preferences, including discreet mode. It clears unsaved drafts. The app validates the file and verifies the replacement in a single storage transaction before reporting success.

Reset requires typing `RESET`. It removes only Clear Mind data from this browser. Downloaded copies remain wherever you saved them.

## Offline use and installation

Visit the app online first and check **Settings → Offline use** for “Ready to reopen offline”. Reopen the same address in the same browser. You can write, review, search and transfer backups offline. Where supported, choose **Install app** or **Add to Home Screen** from your browser menu. If installation uses a separate storage profile, use a backup to move your entries.

### GitHub Pages

After merging, a repository owner can select **Settings → Pages → Deploy from a branch → main → / (root)** and save. Once deployed, open [Clear Mind on GitHub Pages](https://bharath130606.github.io/clear-mind/). The files use relative paths and require no build. When publishing an update, bump the shell version in `sw.js` and keep its asset list current. Close old tabs and reopen online to activate an update.

### Run locally and test

From the repository folder, run `python3 -m http.server 3000 --bind 127.0.0.1` and open `http://127.0.0.1:3000/`. Use a stable address and port to retain access to your data. Opening the HTML file directly bypasses features that require HTTPS or localhost.

Use Node.js 22 or newer for the dependency-free automated tests.

```sh
node --test
```

The optional browser checks use a temporary development installation of Playwright and Chromium. Run them from the repository root.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node checks/browser.cjs
```

Set `CHROMIUM` to an installed Chromium executable to skip the browser download. Set `SCREENSHOTS` to an output directory to capture the five viewport runs. The suite starts a local server under `/clear-mind/` and uses isolated browser profiles with synthetic data.
