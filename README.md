# Kite Hours

An app for the kite instructors in Langebaan. Open it at **https://cryptodudez.github.io/Kite-hours/** and add it to your home screen.

## Tabs

- **Log:** log your hours and clients each day, set a monthly goal, see what you've earned (set your hourly rate in ⚙︎), and send the month's hours to the boss as a plain note.
- **Perspective:** a 16-day wind forecast for Langebaan. It shows which days are *definitely* or *possibly* good for lessons, which student levels (0–7) can go, which beach to use, and how long a lesson day you could get (2–8 hrs). It also shows how many lesson days you need to hit your monthly goal.
- **Calendar:** your Cape Sports Center lessons from Google Calendar, next to the hours you've logged. Tap a day and you can log its lessons in one tap.

Hours are saved on each person's own phone.

## Wind rules

All the rules are at the top of `js/wind.js` and are easy to change:

| Wind | Main Beach | Shark Bay |
| --- | --- | --- |
| South (SSE–SW) | All levels, about +5 kn from the venturi | All levels (the backup when Main Beach is blown out) |
| North (NW–NNE) | All levels | No: the wind is offshore there |
| West (WSW–WNW) | Levels 0–1 only | Levels 3–4, only if gusts reach 15+ kn and it's under 24 °C |
| East | No | No |

Wind ranges for each level (average knots at the beach): L0 5–20 · L1 10–25 · L2 11–25 · L3 12–25 · L4 12–27 · L5 12–28 · L6 12–30 · L7 10–32.

The forecast comes from [Open-Meteo](https://open-meteo.com/). It is free and needs no key.

## One-time Google Calendar setup

The calendar sync needs a Google "Client ID". It's free and takes about 10 minutes.

1. Go to https://console.cloud.google.com/ and create a project called **Kite Hours**.
2. Go to **APIs & Services → Library**, search for **Google Calendar API**, and click **Enable**.
3. Go to **APIs & Services → OAuth consent screen** (on newer screens it's **Google Auth Platform**):
   - Under User type, choose **External**. For App name, enter **Kite Hours**, and add your email.
   - Under **Audience / Test users**, add the Gmail address of each instructor who'll use the calendar.
4. Go to **Credentials → Create credentials → OAuth client ID**:
   - Under Application type, choose **Web application**.
   - Under **Authorized JavaScript origins**, add `https://cryptodudez.github.io`
   - Under **Authorized redirect URIs**, add `https://cryptodudez.github.io/Kite-hours/`
   - Click **Create**, then copy the **Client ID**. It ends in `.apps.googleusercontent.com`.
5. Paste the Client ID into `GOOGLE_CLIENT_ID` at the top of `js/calendar.js`, or send it to Claude.

While the app is in "testing" mode, Google shows a "Google hasn't verified this app" screen. Tap **Continue**. Only the test users from step 3 can connect. The app can only *read* calendars and never changes them.
