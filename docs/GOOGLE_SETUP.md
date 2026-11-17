# Google Drive sync setup (one time, about 10 minutes)

Naal Plan saves one backup file in your Drive's **hidden app folder** (`appDataFolder`). The app can only see its own file, never the rest of your Drive.

You need your own Google OAuth *client ID* (a public identifier, not a secret).

1. Open https://console.cloud.google.com and create a project (e.g. "Naal Plan").
2. **APIs & Services → Library** → search **Google Drive API** → **Enable**.
3. **APIs & Services → OAuth consent screen** (or "Google Auth Platform"):
   - User type: **External**, app name **Naal Plan**, your email as support/contact.
   - Scopes: add `.../auth/drive.appdata` and `.../auth/userinfo.email`.
   - Leave publishing status as **Testing** and add **your own Gmail** under **Test users**.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: add every address the app is served from, for example
     `https://srini1812.github.io` (GitHub Pages) and `http://localhost:8080` (local testing).
5. Copy the **Client ID** (ends with `.apps.googleusercontent.com`) into `www/config.js`:
   ```js
   const GOOGLE_CLIENT_ID = 'xxxxxxxx.apps.googleusercontent.com';
   ```
6. Commit and redeploy. In the app: **Settings → Google Drive backup → Connect**.

## Notes
- In **Testing** mode Google may ask you to sign in again about once a week; this is expected.
- Works in Chrome (installed PWA or browser tab). The Android APK needs a native Google sign-in plugin, because Google blocks OAuth inside a WebView. That is planned as a follow-up step.
- Sync merges changes record by record (the latest edit wins, deletions are remembered), so using two devices is safe.
