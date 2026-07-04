# Master App — Frontend

Expo (React Native + react-native-web) app. One codebase for iOS, Android, and
web/desktop browsers.

## Setup

1. `npm install`
2. Make sure the backend is running (see `../backend`).
3. If testing on an Android emulator or physical device, update
   `app.json` → `expo.extra.apiUrl` (Android emulator: `http://10.0.2.2:4000`,
   physical device: your machine's LAN IP).
4. `npm run web` (desktop/browser) or `npm start` (then scan the QR code / pick
   a simulator for mobile).

Log in with the seeded admin account: `admin` / `admin123`.

## Structure

- `src/context/AuthContext.js` — login/logout, persists JWT + user via AsyncStorage
- `src/api/client.js` — axios instance, attaches the JWT to every request
- `src/navigation/RootNavigator.js` — swaps between the login stack and the
  main (dashboard + app) stack based on auth state
- `src/screens/DashboardScreen.js` — fetches `GET /api/apps` (already
  role-filtered by the backend) and renders them as cards
- `src/screens/AppScreen.js` — placeholder shell opened when tapping an app
  card; as each app gets built, route on `route.params.slug` to a real
  screen/component here instead
