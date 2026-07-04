# Master App — Frontend

Expo (React Native + react-native-web) app. One codebase for iOS, Android, and
web/desktop browsers.

## Setup

1. `npm install`
2. `npm run web` (desktop/browser) or `npm start` (then scan the QR code / pick
   a simulator for mobile).

Log in with the hardcoded credentials: `Umar` / `123` (see
`src/context/AuthContext.js` — this is temporary until the backend auth is
wired back up).

## Structure

- `src/context/AuthContext.js` — login/logout, persists session via
  AsyncStorage. Login is currently hardcoded client-side; swap in the real
  `POST /api/auth/login` call once the backend schema/auth is ready.
- `src/api/client.js` — axios instance, attaches the JWT to every request
  (not currently used until login talks to the backend again)
- `src/navigation/RootNavigator.js` — swaps between the login screen and the
  authenticated stack based on auth state; the authenticated stack's header
  is replaced with `Navbar`
- `src/components/Navbar.js` — shown on every authenticated screen: username
  top right, plus "Home" (navigates to Dashboard) and "Logout"
- `src/screens/DashboardScreen.js` — currently a blank "App Dashboard" page;
  this is where the role-based app cards will come back once there's a
  real apps list to show
