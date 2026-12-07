# Mara Ellison Photography: GitHub Pages site

A static portfolio (no build step) with a built-in admin page. Only someone holding a GitHub access token for your repository can edit it.

## Put it online

1. Create a new **public** repository on GitHub (GitHub Pages is free for public repositories). Name it `YOURNAME.github.io` for a site at `https://YOURNAME.github.io/`, or any name for `https://YOURNAME.github.io/REPO/`.
2. Upload everything in this folder to the repository root: `index.html`, `photos.json`, `assets/`, `images/`, `admin/`, `.nojekyll`. (On github.com choose Add file, then Upload files, and drag the contents in. Make sure `.nojekyll` goes too.)
3. In the repository open **Settings, then Pages**. Under Build and deployment choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The site is live in about a minute.

## Sign in as administrator

1. Create a token: GitHub, then Settings, Developer settings, Personal access tokens, **Fine-grained tokens**, Generate new token. Set Repository access to **Only select repositories** and pick this repository. Under Permissions, Repository permissions, set **Contents** to **Read and write**. Generate it and copy it (GitHub shows it once).
2. Open `https://YOURNAME.github.io/REPO/admin/`. Owner and repository are filled in for you. Paste the token and sign in.
3. Add photos, reorder (drag the handle, use the arrows, or type a position number), edit titles, categories and notes, choose the About photo, then **Save changes**. Everything goes into one commit and the live site refreshes in about a minute.

Nobody else can edit: saving needs your token, and GitHub rejects anyone without write access. Tick "Keep me signed in" only on devices you trust. If a token is lost, delete it under GitHub Settings, Developer settings.

## Good to know

- Photos are shrunk to 2400 px on the long edge in your browser before upload, which also removes location data from the picture.
- The sample photos are drawn placeholders. Use **Remove sample photos** in the admin once you have your own.
- Your photos are public, because the repository is public. Keep GitHub's limits in mind: about 1 GB per repository and per Pages site.
- Text such as your name, the About paragraphs and the email address lives in `index.html`. Edit it on GitHub with the pencil icon.
- A custom domain works. Fill in owner, repository and branch by hand on the admin sign-in form.
