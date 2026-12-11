# 01: Move to SvelteKit and add the Forensic Simulator landing page

**What to build:** The site becomes Forensic Simulator, a static SvelteKit site (no server, see ADR 0002). Visitors land on a page at `/` that leads to each simulation. Evidence Room moves to `/evidence-room` and looks and behaves exactly as it does today. The Fingerprint Lab (for students) and Fingerprint Generator (for teachers) appear on the landing page as "coming soon". The README's tech-choices section, which says "not SvelteKit", is updated to explain the switch.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The landing page at `/` lists Evidence Room under "For students", with the Fingerprint Lab and Fingerprint Generator marked "coming soon"
- [ ] Evidence Room works at `/evidence-room` with no visible change in look or behaviour, including its printed report
- [ ] About and Privacy pages keep their current addresses
- [ ] The site builds to static files and deploys on Vercel as before
- [ ] The dev server still runs on port 8000 and accepts the exe.xyz and edtechathon.com hosts
- [ ] Type checking passes
- [ ] README describes the new structure and why SvelteKit is now used
