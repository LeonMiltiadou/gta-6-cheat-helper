# GTA 6 cheat codes

An unofficial fan page, not linked to Rockstar Games. It is under the MIT license.
The source is at https://github.com/LeonMiltiadou/gta-6-cheat-helper.
Open `index.html` from disk and it works with no install or network. Published on Firebase, it also has a Sign in button:
signing in with Google saves stars and ticks, and the account menu switches accounts, signs
out, clears a shared device or deletes the account. The sign-in code is fetched only when
someone opens the Sign in box, or when the device was left signed in.

## Tests

`npm test` runs every test. It needs the Firebase tool and Java, because the access rules
are tested against the local database emulator. No sign-in or project is used.

## Trying sign-in locally

    node site.js
    firebase emulators:start --only auth,firestore,hosting --project demo-gta6

Then open `http://127.0.0.1:5055/?emulator`, or `/cheat-codes?emulator` for the cheat list.

## Publishing

`site.js` builds the published folder. It writes the cheats into one page for each of the two
addresses in `pages.js`, and adds `sitemap.xml` and `robots.txt`. It also publishes a Google
Search Console ownership file (`google….html`) kept beside it.

`firebase deploy --only hosting,firestore:rules` publishes the page and the access rules to
the project named in `.firebaserc`; `config.js` names the same one. Stay on the free Spark
plan and link no billing account.

`authDomain` in `config.js` is the page's own address, `gta6-cheats.leonm.co.uk`, so sign-in
returns through that address. Google's window names the registered domain, `leonm.co.uk`, rather
than the free address. The free address `cheat-postcards-becd.web.app` still opens the same files. The project's Google sign-in web client has to list
`https://gta6-cheats.leonm.co.uk/__/auth/handler` among its authorized redirect URIs, beside
`https://cheat-postcards-becd.web.app/__/auth/handler` and the `firebaseapp.com` one, before
such a page is published.
