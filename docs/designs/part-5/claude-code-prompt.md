We're starting Part 5 of the plan: Toestemmingen becomes its own item in the MijnOverheid side
menu and follows the consent pages of the GBO demo (Tasks 32 to 36), on the branch
`feat/toestemmingen` (the plan's Part 5 header).

Read in full before changing anything:

1. `CLAUDE.md`
2. `docs/superpowers/specs/2026-11-19-mijnoverheid-wonen-ux-design.md`: "Part 5, 29 December
   2026", the information architecture, sections 1, 3, 8 (8b and 8c) and 10, "Stand-in frame and
   scenario switch", "Contract additions for Part 5", and open questions 10 and 15
3. `docs/superpowers/plans/2026-11-19-mijnoverheid-wonen.md`: the global constraints and Part 5
4. `docs/runbook.md`
5. `docs/designs/part-5/`: open `reference.html` and look at every PNG. The spec's text is
   leading where they differ.
6. For comparison only, when a detail is unclear: `../GBO-demo/toestemmingsportaal-frontend/src`,
   in `components/MijnOverheidLayout.tsx`, `components/consent-list/`,
   `components/consent-detail/`, `pages/MijnToestemmingen*.tsx`, `pages/ToestemmingConsent.tsx`
   and `pages/ToestemmingBevestiging.tsx`. Never change anything in that repository, and copy no
   code from it: it has other styling, a table built from ARIA roles, and rules in the browser.

Work through the plan task by task with superpowers:subagent-driven-development (or
superpowers:executing-plans). Older unchecked steps (Task 23a Step 7, Task 30 Step 7, Task 30a
Step 7, Task 31 Step 3) are the owner's or already done; the first step for you is Task 32,
Step 1. Confirm with me that this is where to resume.

Pay attention to:

- **The same words.** A label, heading or button that both demos have is spelled as in the spec,
  letter for letter, also where another word would be simpler Dutch. Report such a word; don't
  change it.
- **No business logic in `src/`.** The tab follows from the API's `groep`, never from `status` or a
  date. The page may count, choose a tab and look up the `verlooptOp` of the chosen duration.
- **The action type `beheer-gegevens` stays.** It is a value in the contract; renaming it would be a
  breaking change. Only its `tekst` and its route change.
- **Old addresses keep working** through the redirects of Task 33.
- **The phone.** The side menu is hidden there today. Check at 375 px that Toestemmingen can be
  reached from Wonen, and that no page is wider than the viewport.
- **Contract first,** and examples generated from the handlers. If the ADR linter objects, stop and
  ask.
- **The frame** (header, menu look, footer) follows the G&B design, not the GBO demo.

The rules in `CLAUDE.md` apply as always: ask before every commit, no Claude attribution
anywhere, no bypassed hooks, never start the dev server or run `npm ci`, and ask clarifying
questions one at a time with your recommendation. If the plan turns out to be wrong or
incomplete, stop and ask, and record an agreed deviation under its task.
