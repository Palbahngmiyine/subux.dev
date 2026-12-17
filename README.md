# Subux

Personal writing at https://www.subux.dev.

## Article tags

Add tags in [article-tags.json](src/public/article-tags.json) under the
article's collection (`articles`, `tech`, or `translations`). Use the path
relative to that collection without `.md`. For example, the entry for
`src/translations/cilium-routing.md` is `"cilium-routing": ["Kubernetes", "Cilium"]`.
Keep the key in sync when moving or renaming a post. Untagged posts still
appear under 전체. Subux 0.3 does not publish frontmatter tags to the theme.
