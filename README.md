# Kite Hours

An app for the kite instructors in Langebaan. Open it at **https://cryptodudez.github.io/Kite-hours/** and add it to your home screen.

## Tabs

- **Log:** log your hours and clients each day, set a monthly goal, see what you've earned (set your hourly rate in ⚙︎), and send the month's hours to the boss as a plain note.
- **Calendar:** your Cape Sports Center lessons from Google Calendar, next to the hours you've logged. Tap a day and you can log its lessons in one tap.

Hours are saved on each person's own phone.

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
