# Isabella Almaraz Photography: GitHub Pages site

A static portfolio (no build step) with a built-in admin page. Only someone holding a GitHub access token for your repository can edit it. It works on phones, tablets and desktops.

## Put it online

1. Create a new **public** repository on GitHub (GitHub Pages is free for public repositories). Name it `YOURNAME.github.io` for a site at `https://YOURNAME.github.io/`, or any name for `https://YOURNAME.github.io/REPO/`.
2. Upload everything in this folder to the repository root: `index.html`, `photos.json`, `assets/`, `images/`, `admin/` and `.nojekyll`. (On github.com choose Add file, then Upload files, and drag the contents in. Make sure `.nojekyll` goes too; if your computer hides files starting with a dot, add an empty file named `.nojekyll` on GitHub with Add file, then Create new file.)
3. In the repository open **Settings, then Pages**. Under Build and deployment choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The site is live in about a minute.

## Sign in as administrator

1. Create a token: GitHub, then Settings, Developer settings, Personal access tokens, **Fine-grained tokens**, Generate new token. Set Repository access to **Only select repositories** and pick this repository. Under Permissions, Repository permissions, set **Contents** to **Read and write**. Generate it and copy it (GitHub shows it once).
2. Open `https://YOURNAME.github.io/REPO/admin/`. Owner and repository are filled in for you. Paste the token and sign in.
3. Choose **Add photos**, pick as many as you like, then choose the Subject, Date and Film type once for the whole batch. Reorder by dragging the handle, using the arrows, or typing a position number. Edit titles, notes and any photograph's Subject, Date or Film type, choose the image across the top of the page, then **Save changes**. Everything goes into one commit and the live site refreshes in about a minute.

Every photograph needs a Subject, a Date and a Film type. Saving is held until none are missing. Subject and Film type dropdowns list the values already in use, and "+ New…" adds another.

Nobody else can edit: saving needs your token, and GitHub rejects anyone without write access. Tick "Keep me signed in" only on devices you trust. If a token is lost, delete it under GitHub Settings, Developer settings.

## On the site

- **My Photography** has dropdowns for Subject, Date (by year) and Film type, which can be combined, plus a Sort by menu (My order, newest or oldest first, Subject A to Z, Film type A to Z). A Clear button resets them.
- The Accordion and Grid buttons switch the layout without reloading.
- Home goes to the top of the page and Images to My Photography.

## Good to know

- Photos are shrunk to 2400 px on the long edge in your browser before upload, which also removes location data from the picture.
- The sample photos are drawn placeholders. Use **Remove sample photos** in the admin once you have your own.
- Your photos are public, because the repository is public. Keep GitHub's limits in mind: about 1 GB per repository and per Pages site.
- Your name and the footer text live in `index.html`. Edit it on GitHub with the pencil icon.
- A custom domain works. Fill in owner, repository and branch by hand on the admin sign-in form.
a
