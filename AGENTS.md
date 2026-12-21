# Executor apps

Public repo. Every app here is also a public listing on Executor Explore, so everything committed
is public: no client names, private hostnames, account or app IDs, emails, tokens or real
personal data. Demo data and screenshots use invented people. Private apps live in the private
fleet repo, never here.

## Layout

One folder per app, named after its package slug: `brain`, `life-os`, `agent-feedback`. Each has
`package.json` (pinned `apps` version), `index.ts`, numbered `migrations/` (never edit an applied
one; add the next number), optional `skills/<name>/SKILL.md`, and its listing `README.md`.

## Change an app

1. Type-check from the app folder with the pinned framework:
   `npm install --no-package-lock --ignore-scripts`, then
   `npx -y -p typescript@7 tsc --ignoreConfig --noEmit --strict --skipLibCheck --module nodenext --moduleResolution nodenext --target es2022 index.ts`
   (life-os builds its page from `web/` with Vite first).
2. Commit and deploy to the owner's Executor app with `executor apps commit --app <id> --files
   <folder> --expected <last-commit>` and `executor apps deploy`. `executor apps list` gives the ids.
3. Bump `version` in `package.json`, then `executor apps publish --app <id> --commit <commit>`
   updates the Explore listing. Ask the owner before publishing.
4. Run the privacy grep from Executor's `app-publishing` skill on the folder before every push.
