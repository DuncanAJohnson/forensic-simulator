<script lang="ts">
  import InfoPage from "#lib/components/InfoPage.svelte";
  import TopBar from "#lib/components/TopBar.svelte";
</script>

<svelte:head>
  <title>Privacy | Forensic Simulator</title>
  <meta name="description" content="What Forensic Simulator collects, what it doesn't, and why." />
</svelte:head>

<TopBar back={{ href: "/", label: "← ALL SIMULATIONS" }} />

<InfoPage
  eyebrow="Forensic Simulator"
  title="PRIVACY"
  lead="What we collect, what we don't, and why."
>
  <section class="info-card">
    <p>
      Forensic Simulator does not collect personal information from visitors or students. We use
      Cloudflare Web Analytics to anonymously count the number of visits, which helps us understand
      how Forensic Simulator is being used in classrooms. Cloudflare Web Analytics is cookieless, does not
      fingerprint visitors, and does not track users across other sites. See Cloudflare's
      <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">
        privacy policy
      </a>
      for details. We do not share, sell, or otherwise transfer any visitor data to third parties.
      Evidence Room keeps your progress through a case in the page itself: nothing is saved to your
      device, and reloading the page simply starts a fresh case.
    </p>
    <p>
      The Fingerprint Generator saves the activities a teacher builds in that teacher's own browser
      (its local storage), and nowhere else. They never reach our servers. A teacher can download a
      backup file of them and restore it on another computer; clearing the browser's site data
      deletes them. A Fingerprint Lab activity travels entirely inside its student link.
    </p>
    <p>
      In the Fingerprint Lab, a student's name and answers are saved only in their own browser, so
      a reload doesn't lose their work. Nothing is sent to us or to their teacher: students hand in
      the practice report they print themselves.
    </p>
    <p class="follow-up">
      Questions or concerns? Email
      <a href="mailto:support@teacher.dev?subject=forensicsimulator%20privacy">
        support@teacher.dev
      </a>.
    </p>
  </section>
</InfoPage>

<style>
  .follow-up {
    margin-top: 18px;
  }
</style>
