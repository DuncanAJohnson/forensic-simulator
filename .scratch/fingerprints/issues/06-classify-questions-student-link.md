# 06: First activity: Classify questions through a student link

**What to build:** The first complete path from teacher to student. In the Fingerprint Generator a teacher builds an activity (a title and a list of Classify questions, each with its own print) and gets a student link. Everything needed to rebuild the activity is inside the link, in a versioned format (see ADR 0003). A student opens the link in the Fingerprint Lab and, for each question, marks the core(s) and delta(s) on the print, picks the pattern subtype and enters the ridge count(s). They check their answer, see what was right and wrong, and can try again. Every student with the same link sees the same prints.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The teacher can add, reorder and remove Classify questions and give the activity a title
- [ ] The teacher previews each print and can swap it with "new print"
- [ ] The teacher can copy the student link
- [ ] The link opens the same activity with identical prints on any device
- [ ] The link format carries a version number, and a test pins the current format so later changes cannot break links already shared
- [ ] A mark on a core or delta counts if it is within about two ridge widths of the true point
- [ ] Ridge counts must be exact; arches take "N/A" for ridge count and 0 cores and 0 deltas
- [ ] The student can check each question, see feedback, and try again
- [ ] The Fingerprint Lab uses the "lab bench" look while sharing the site's top bar, fonts and colours
- [ ] Works on Chromebooks, laptops and tablets with mouse or touch
