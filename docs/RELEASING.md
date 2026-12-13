# Building, releasing and updating

1. **Signing key (once).** Run `scripts/create-signing-key.sh` on a machine with a JDK. In GitHub, Settings, Secrets and variables, Actions, add `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Optionally add `ANDROID_CERT_SHA256` so a wrong key fails the build. Keep the .jks file safe and out of git: updates only install over the old app if signed with the same key. (This is a new key; do not reuse the movies app key.)
2. **Release.** Change `version` in `package.json`, describe changes in `RELEASE_NOTES.md`, push. `.github/workflows/android.yml` checks types, lint and tests, builds and signs the APK and publishes a GitHub Release `farm-favorites-X.Y.Z.apk`. Pushes without a version change attach a `-TEST.apk` to the run only.
3. **Install.** Open the Releases page on the phone, download the APK, allow installs from that source.
4. **Updates.** The app checks Releases when opened. If a newer version exists it shows **New version ready** with **Update now**; Android then asks you to tap Install. Settings, About, Check for updates does it manually.

The update check needs the repository to be **public** (no password in the app). Recipes and keys are never in the repo.
