# Gym Coach

A free workout app for a home gym. It plans each 25-minute session, logs your sets, keeps your history on your phone, and progresses you safely.

## Put it on your iPhone (about 15 minutes, once)

You need a free GitHub account. GitHub Pages hosts the app for free.

1. On a computer, go to **github.com** and sign up (free plan).
2. Click the **+** at the top right, then **New repository**.
   - Name it `gym-coach`.
   - Choose **Public** (free Pages hosting needs this; only the app's code is public, your workout log stays on your phone).
   - Click **Create repository**.
3. On the new repository page, click **uploading an existing file**.
   Drag in all of these files: `index.html`, `styles.css`, `app.js`, `rules.js`, `exercises.js`, `figures.js`, `manifest.json`, `sw.js`, `icon-180.png`, `icon-512.png`.
   Click **Commit changes**.
4. Go to **Settings** (tab along the top), then **Pages** (left menu).
   Under **Branch**, pick **main** and **/ (root)**, then **Save**.
5. Wait a minute or two, then refresh that page. It shows your link, something like
   `https://YOUR-USERNAME.github.io/gym-coach/`.
6. On your iPhone, open that link in **Safari** (it must be Safari).
7. Tap the **Share** button (square with an up arrow), scroll down, tap **Add to Home Screen**, then **Add**.
8. Open **Gym Coach** from your home screen from now on.
   Your log is stored inside the home-screen app. It is separate from the Safari tab, so always use the icon.

## Reminders

- **Google Calendar (most reliable):** each week, Today asks which days you'll lift. Tap **📅 Add … to Google Calendar** for each day; Google Calendar opens with the event filled in, so just tap **Save**. You get Google Calendar's usual alert for it.
- **Notifications:** turn on **Reminder notifications** on the Data screen and tap **Allow**. This needs iOS 16.4 or later and the home-screen app. A web app with no server can only send these when you open it, so treat them as a bonus; the calendar alerts are the ones that arrive on their own.

## Keeping your data safe

- Your workouts live only on your phone. Every couple of weeks, go to **Data**, tap **Export backup**, and choose **Save to Files** (iCloud Drive is a good spot).
- To move to a new phone, install the app there and tap **Import backup**.
- **Export for a Claude review** makes a readable summary you can attach in a chat with Claude.

## Updating the app later

When Claude changes a file, upload the new version to the same GitHub repository (Add file > Upload files) and commit.
Also bump the version in `sw.js` (for example `gym-coach-v2` to `gym-coach-v3`) so phones pick up the change.
Close and reopen the app twice to see the update.

## Where the rules live

- `rules.js`: every coaching number (sets, reps, rest, jumps, deload timing, safety rules) is in `RULES` at the top.
- `exercises.js`: exercises, favourites, starting weights, form cues, and which exercises pair together.
- `figures.js`: the start and end stick-figure poses for each exercise.
