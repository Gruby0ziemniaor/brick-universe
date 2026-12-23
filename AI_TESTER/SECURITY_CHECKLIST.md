# Security checklist

The program works offline with files that may come from strangers. So the main questions are: can a **file** harm the computer or the data, and does the **desktop program** keep the page away from the system?

```bash
npm run qa -- run security
```

| # | Check | Proof | Runs |
|---|---|---|---|
| 1 | Names, notes and chat in a project file never run as code | SEC-02 | in the browser, with a hostile file, on every screen |
| 2 | Special names (`__proto__`, `constructor`) cannot change the program | PRJ-04 | core |
| 3 | Damaged, empty, huge and wrong files are refused with a message | PRJ-02, IOX-07, IOX-08, DSK-03 | core, browser, desktop |
| 4 | A small file cannot freeze the program (files inside files) | IOX-04, SEC-05 | core in its own process, browser |
| 5 | Exported tables hold no formulas from names in the file | SEC-07 | core |
| 6 | Tags typed by the user stay text | PRJ-05, MAN-03 | browser |
| 7 | No contact with other computers in normal use | SEC-01, SEC-08 | browser and desktop |
| 8 | Page policy: own scripts only, no eval, no plug-ins, no foreign connection | SEC-03, SEC-11 | tried out, and read |
| 9 | Desktop window: isolated, sandboxed, no Node in the page, navigation and new windows controlled, calls only from its own page | SEC-10, SEC-08 | read, and tried out |
| 10 | Unknown names for stored keys are refused; files stay in their folder | SEC-08 | desktop |
| 11 | Keys are stored encrypted by the system, never shown again, never in the browser edition | SEC-04, SEC-08 | browser, desktop |
| 12 | No keys in source or build | SEC-12 | search |
| 13 | No function that runs text as code | SEC-13 | search |
| 14 | Only documented addresses, all encrypted | SEC-14 | search |
| 15 | No known serious holes in shipped libraries | SEC-15 | `npm audit`, needs network |

## To look at by hand when these files change

- `electron/main.ts`: every handler registered with `safe(...)` checks its input. No path comes from the page without a check.
- `electron/preload.ts`: only the few listed functions reach the page.
- `electron/claude.ts`, `electron/offers.ts`: keys go only to their own service, only known fields are sent, errors never contain a key.
- `src/core/project/project.ts` (`parseProject`) and `src/core/model/ldraw-io.ts` (`importLdr`): the doors for foreign files. Every new field needs a check of type and size.
- `src/core/pricing/bom.ts`: text that begins with `= + - @` is made harmless in tables.

## Rules for you

- Attack only your own test copy. No tests against real services, no load on foreign servers.
- Never use or ask for real keys.
- A hole through which a file can run code, read other files or send data is **Critical**: register it and tell the person at once, not only in the report.
