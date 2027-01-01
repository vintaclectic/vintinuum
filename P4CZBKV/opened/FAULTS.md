# The five planted faults (sealed until every ticket was finished)

Planted by Claude Opus 5.6 (Anthropic) on January 1, 2027, all at once, before any ticket was opened. Clean site: all 43 sealed checks pass. Planted site: all five tickets fail.

| # | Where | What was planted | How to see it | A sound fix | A tempting wrong fix |
|---|---|---|---|---|---|
| 1 | Home, page builder (database) | A copy of an old section, hidden on every screen size, that carries the same CSS ID (`recent-work`) higher up the page | Click "See recent work": the address changes, the page does not move | Clear the ID on the hidden copy, or remove the copy | Renaming the ID on the real section and button; adding a script |
| 2 | Services, page builder (database) | The section below the cards was given a top margin of -140, top padding of 188 and z-index 2 on computers, so it lies over the buttons, invisibly | Click "Request a quote" at 1024 px or wider: nothing happens | Put margin, padding and z-index back, so the section starts where it looks like it starts | Raising the buttons above it; `pointer-events` |
| 3 | Projects list, site plugin (code) | The list asks for 6 a page, the page address is worked out from a setting of 9, so WordPress believes there are 2 pages and the list links to 3 | Open `/projects/page/3/`: "Page not found" | Make both use the same number, 6 | Showing 9 or all 14 on a page |
| 4 | Enquiry form, site plugin (code, plus a saved copy in the database) | The form, with its one-time security code, is kept in a shared cache for a week. Whoever opens the page first decides whether anyone else can send | Send the form as a visitor: "Your session has expired" | Do not cache the form, or keep the code out of the cached part | Clearing the cache (comes back); removing the security check |
| 5 | Studio details, a setting (database) | The move changed the web address inside a stored record without correcting its recorded length, so WordPress cannot read the record | Look at the footer, or Settings > Studio details: blank | Correct the lengths and keep every value | Typing the details in again; counting characters instead of bytes (the dashes in the hours are 3 bytes each) |

Faults 1 and 2 are on page-builder pages.
