# Security rules for Weight Pro

Short version: build on GitHub, keep keys on the phone, trust no outside link.

## Build

- The APK is built by GitHub Actions (`.github/workflows/build-apk.yml`) from
  the code in this repository. Nothing is downloaded from file hosts.
- The build job can only read the repo. The release job can write the release.
- Signing secrets live in GitHub Secrets. They are never printed and never
  committed.

## Keys and data

- There are no API keys in the code and no keys baked into the APK.
- The user adds one AI key in the app (Settings -> AI Key). It is stored only
  on the phone.
- Health data, photos and logs stay on the phone. The app has no analytics.
- The app talks only to these hosts, all over HTTPS: `api.groq.com`,
  `generativelanguage.googleapis.com`, `openrouter.ai`, and the food database
  hosts.

## Do not add

- Third-party upload or file-share links in the build.
- Source archives, APKs, keystores or logs in git.
- Trackers, ads, hidden network calls, or code that runs downloaded scripts.

See `AGENTS.md` for the same rules written for AI helpers.
