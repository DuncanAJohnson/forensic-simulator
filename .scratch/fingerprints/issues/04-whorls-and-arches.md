# 04: Whorls and arches

**What to build:** The Fingerprint Generator can make every pattern subtype, not just loops: plain whorl, central pocket loop whorl, double loop whorl, plain arch and tented arch, plus "random subtype". Accidental whorls are left out (see the teacher notes). Each comes with a correct answer key.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] All seven subtypes can be chosen, plus random
- [ ] Plain whorls: one core, two deltas, and a line between the deltas crosses recurving ridges
- [ ] Central pocket loop whorls: one core, two deltas, and a line between the deltas does not cross a recurving ridge
- [ ] Double loop whorls: two cores and two deltas forming an S shape; each delta's ridge count is measured from the core nearest that delta
- [ ] Whorls have one ridge count per delta
- [ ] Plain and tented arches have no core, no delta and no ridge count; tented arches show a clear upthrust
- [ ] Answer key images (ticket 03) show the right landmarks for every subtype
- [ ] Automated tests check core and delta counts for every subtype across many seeds
