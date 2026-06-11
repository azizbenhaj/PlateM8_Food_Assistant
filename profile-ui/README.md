# Profile UI (React)

Multi-page demo: landing → sign in / sign up (2 steps) → dashboard with macro rings.

## Prerequisites

- [Node.js](https://nodejs.org/) 18+ (`npm` included)

**Do not run `pip install npm`** — that is unrelated.

If `npm` is missing: `brew install node`, then open a new terminal.

## Run

```bash
cd food_assistant/profile-ui
npm install
npm run dev
```

Open **http://localhost:5173**

## Flow

| Screen | What happens |
|--------|----------------|
| **Landing** | Platform description → Sign in or Sign up |
| **Sign in** | Address + password → dashboard if profile exists in `users.json` |
| **Sign up 1** | Name, family name, address, country (type/pick), passwords |
| **Sign up 2** | Weight, height, activity → estimated intakes (editable), sports |
| **Dashboard** | 4 rings, edit targets & sports, save to `users.json` |

## Country field

Built-in country list + HTML `<datalist>` — type or pick from suggestions.

## Data

Profiles are stored in **`users.json`** at the project root (via the Vite dev API at `/api/users`).

```json
{
  "users": [ { "id": "...", "name": "...", "address": "...", ... } ]
}
```

- **Sign-up / dashboard save** writes this file on disk.
- **Signed-in session** is only the profile id in `sessionStorage` (not the full user list).
- Old **`localStorage`** profile data is removed on load.
- **Restart `npm run dev`** after editing `vite.config.js` or if saves fail.
- Passwords are plain text in JSON (demo only — not for production).

## Stop server

`Ctrl + C`
