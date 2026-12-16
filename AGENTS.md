# Rules for every AI agent in this repository

These rules are for all AI helpers that edit this project (the user calls them
"GLM", "the other AI" and so on). Follow them without exception.

## 1. Only GitHub

- Build the APK **only** with GitHub Actions, from the source in this repository.
- Do **not** download source from any other site. No filebin, tmpfiles, Mega,
  Google Drive, Dropbox, paste sites or chat uploads.
- The real source is committed in `app/` and `android/` in this repo. The
  workflow builds from the checkout. Do **not** add other archives or download
  the source from any site.
- `weight-pro-source.zip` in old history (commit `0f57a4e`) and `patch/` are
  kept for history/reference only.
- Do **not** pipe a URL into a shell (`curl ... | bash`) and do **not** run
  code from a link.
- The only downloads allowed in CI are the official toolchains: Google Android
  SDK (`dl.google.com`) and the official GitHub actions.

## 2. No secrets in the code, the APK or the logs

- Never put an API key, token or password in a source file, a document, a
  commit, a log line or the built APK.
- A key baked into an APK can be read by anyone. That is a leak, not a feature.
- The user types the AI key in the app. It stays on the phone in
  `localStorage` and is used from there.
- GitHub Secrets are for signing only (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`,
  `KEY_ALIAS`, `KEY_PASSWORD`). Do not use `BUILTIN_*_API_KEY` secrets.
- Never ask the user to paste a key into chat.

## 3. Keep the build small and honest

- Do not commit: `.zip`, `.apk`, `.idsig`, `.keystore`, `.jks`, `node_modules`,
  `out`, `.next`, `android/build`, `android/assets/app`, logs, `.env*`.
- Do not add admin pages, trackers, ads or analytics.
- Every network call must go to a known host over HTTPS: `api.groq.com`,
  `generativelanguage.googleapis.com`, `openrouter.ai`, Zhipu GLM
  (`open.bigmodel.cn`, `api.z.ai`) and the food database hosts. A new host
  needs a comment that says why.
- Keep one colour theme: indigo/violet (Aurora v3). Do not add a second accent.

## 4. Secure workflow rules

- Set the smallest `permissions:` that the job needs.
  Build job: `contents: read`. Release job: `contents: write`.
- Use `persist-credentials: false` on checkout.
- Never use `pull_request_target` with secrets.
- Build and signing steps must not have access to unrelated secrets.
- Keep `app/` and `android/` buildable from a clean clone.

## 5. Before you finish

- Run `npx tsc --noEmit` in `app/` and make sure `bash android/make-export.sh`
  passes.
- Say in your commit message what you changed and why.
- If a rule blocks your task, say so. Do not work around it.

See `SECURITY.md` and `SECURITY-REVIEW.md`.
