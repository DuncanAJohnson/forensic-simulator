# 02: Generate a loop print and download it as a Classic image

**What to build:** A teacher opens the Fingerprint Generator, picks a left loop or right loop, sees a preview of a generated print, presses "new print" to swap it for another one with the same settings, and downloads it as a Classic image (the whole fingertip as a black-on-white inked oval, PNG). Every print is rebuilt exactly from a seed plus its settings, and knows its own answer key: pattern subtype, core position, delta position, every minutia (kind and position) and its ridge count. This is the foundation everything else stands on (see ADR 0001).

If this proves too big for one go, split it into "ridge pattern" and "minutiae and answer key".

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The Fingerprint Generator page is reachable from the landing page
- [ ] Left loops have ridges entering and leaving on the left as seen on screen; right loops on the right
- [ ] "New print" gives a different print with the same settings
- [ ] The same seed and settings always produce the identical print
- [ ] The downloaded PNG is sharp enough to print at full-page size
- [ ] Each print carries an answer key with its subtype, one core, one delta, its minutiae (using only the canonical minutia kinds in the glossary) and its ridge count
- [ ] Ridge count follows the glossary rule: ridges crossed by a straight line from core to delta, not counting either
- [ ] Automated tests check that the answer key agrees with the drawn print for many seeds
