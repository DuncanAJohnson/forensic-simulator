# 11: Compare questions: one unknown against one known

**What to build:** A teacher can add a Compare question with one unknown print and one known print, choosing whether they should be an identification (a second impression of the same finger, usually in a different condition) or an exclusion (a different finger, which may share the same pattern subtype). The student classifies both prints, then decides. For an identification they mark matching minutiae on both prints in pairs until they reach the activity's match threshold; the app checks each pair really is the same point on the finger. For an exclusion they pick the reason: different pattern subtype, different ridge count, or a minutia that doesn't agree. The teacher sets the match threshold for the activity (default 8).

**Blocked by:** 05, 06

**Status:** ready-for-agent

- [ ] The generator can make a second impression of the same finger whose minutiae correspond to the first
- [ ] The teacher chooses identification or exclusion (or random) and the condition of the unknown print
- [ ] The teacher sets the match threshold for the activity, defaulting to 8
- [ ] The student classifies both prints as in a Classify question
- [ ] An identification is accepted only when enough correct minutia pairs are marked to reach the threshold
- [ ] An exclusion is accepted only with a reason that is actually true for this pair of prints
- [ ] Results appear on the practice report
