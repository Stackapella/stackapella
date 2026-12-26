# Legal texts (drafts for the lawyer)

The words of Stackapella's agreements and legal pages, one Markdown file per document and
language (`en/` first). Each starts with a front-matter block:

- `version`: bumped whenever the words change. A person's acceptance is recorded against the
  version they saw (the singers' agreement's `consent_version`, later the terms).
- `reviewed`: `false` until Hillel's lawyer has checked it. **Nothing marked `reviewed: false` is
  shown to a real person as binding.** The app and the public pages show a "draft" notice on any
  unreviewed text.
  - **One exception:** the singers' agreement (`beta-agreement.md`). Hillel approved its version 2 as binding on
    2026-12-08, unreviewed by a lawyer (version 3 only drops the word "beta"), so it stays `reviewed: false` and carries no "draft" notice.

Lines between `<!-- while a_flag -->` and `<!-- end -->` are shown only while that switch is on for everyone, and those after an
`<!-- otherwise -->` in between until then (`LegalText::asSwitched`), so a page and what it tells of come together. The words about
news by email also stay for as long as anyone's yes is kept (`NewsEmails::inPolicy`).

Drafted by the backend agent (2026-10-26) from the plans; they are starting points for the lawyer,
not legal advice.
