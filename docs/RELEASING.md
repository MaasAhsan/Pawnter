# Publish a new version

1. Change `version` in `package.json`, then run `npm install --package-lock-only`.
2. Add a section for that version at the top of `CHANGELOG.md`.
3. Push to `main`.
4. On GitHub, open **Actions > Release > Run workflow**. It builds the Windows installer and makes a draft release with the changelog text.
5. Open **Releases**, install the attached file on a Windows PC, and check it. Then press **Publish release**.

To release a file you built yourself, open **Releases > Draft a new release**, make a tag such as `v1.5.2`, paste the changelog section and attach the installer. Don't commit installers: GitHub refuses files over 100 MB.
