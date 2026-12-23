# How a bug is reported

One bug = one file `bugs/BUG-xxx.json`. The number is given by the script. `bugs/BUGS.md` (all) and `bugs/HANDOFF.md` (open ones, for the developer) are written from these files.

## Register

After a run there is a draft for every failed case in `results/drafts/`. Fill in what is empty, then:

```bash
npm run qa -- bug new AI_TESTER/results/drafts/LIB-03.json
```

The script refuses incomplete reports, unknown cases and source files that do not exist.

## Template

```json
{
  "title": "Search lists the wrong part first",
  "severity": "Medium",
  "area": "library",
  "cases": ["LIB-03", "LIB-08"],
  "description": "What happens, for whom, how often, and why it matters. Two to four sentences.",
  "steps": ["Open Build", "Type \"brick 2x4\" into the search field", "Look at the first picture"],
  "expected": "Brick 2 x 4 (3001) is the first result.",
  "actual": "Brick 1 x 2 (3004) is the first result. Paste the message of the test here.",
  "evidence": ["AI_TESTER/results/files/.../test-failed-1.png"],
  "suspect": ["src/core/parts/library.ts:230"],
  "recommendation": "Rank whole-word matches in the name before matches in the number."
}
```

| Field | Rule |
|---|---|
| `title` | What is wrong, not what to do. Under 90 letters. |
| `severity` | `Critical`, `High`, `Medium` or `Low`; see [AGENT_INSTRUCTIONS.md](AGENT_INSTRUCTIONS.md) |
| `area` | one of the areas in `cases.json` |
| `cases` | the cases that show it. **They decide later whether the repair is accepted.** No case fits? Write a test and add one. |
| `steps` | so that a stranger can repeat it |
| `actual` | with numbers and the original message |
| `evidence` | pictures and logs; the script copies them to `bugs/evidence/` |
| `suspect` | `file` or `file:line`. The place you found, or the most likely one |
| `recommendation` | an idea for the repair; the developer may do it in another way |

ID, time, version, fingerprint of the source, system and history are added by the script.

## Life of a bug

```text
open ──(developer: bug fixed)──> fixed ──(cases run and pass)──> verified
  ^                                │                                │
  │                                └──(a case fails)──> reopened <──┘ (fails again later)
```

- `fixed` is a claim. It still counts as open.
- `verified` comes only from executed tests, and only when the source has changed since the bug was seen. If the cases pass without a change, they do not show the bug: extend the test first.
- Not a bug after all? Set `status` to `rejected` in the file and add a history entry with the reason. Do not delete the file.
