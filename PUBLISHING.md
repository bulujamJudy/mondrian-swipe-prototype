# Publishing

This project is ready for GitHub Pages. If GitHub CLI auth is expired, refresh it first:

```sh
gh auth login -h github.com
```

Then create the repository and push:

```sh
gh repo create mondrian-swipe-prototype --public --source=. --remote=origin --push
```

The included GitHub Actions workflow deploys the static site to GitHub Pages after pushes to `main`.

If Pages does not deploy automatically, open the repository settings and set:

- Pages source: GitHub Actions
- Workflow: `Deploy static site to GitHub Pages`

The published URL will be shown in the workflow summary, usually:

```text
https://<your-github-username>.github.io/mondrian-swipe-prototype/
```
