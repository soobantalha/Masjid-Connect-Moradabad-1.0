import { LegalPage, LegalSection } from "@/components/legal";

export default function Page() {
  return <LegalPage eyebrow="Monetization transparency" title="Advertising Disclosure" updated="9 December 2026"><p>Masjid Connect Moradabad may support website advertising through Google AdSense. Advertising is not activated by the existence of this page. Publisher approval, real ad-unit IDs, consent and production settings are required.</p>
    <LegalSection title="Where ads may appear"><p>On the public website, responsive placements may appear at the bottom of visitor-facing pages or within suitable in-content positions. Super Admin and Mosque Manager interfaces do not contain advertising.</p></LegalSection>
    <LegalSection title="Restrictions"><p>We do not place ads over daily prayer-time cards, next-prayer countdowns, mosque announcements, notifications, navigation controls or religious text. Ads are never presented as mosque-verified notices, prayer information or Mosque Manager actions.</p></LegalSection>
    <LegalSection title="Consent and testing"><p>Where required, advertising uses Google's consent tooling and remains disabled until consent and approval requirements are satisfied. Development uses test configuration only. No ad revenue is claimed until real reports exist.</p></LegalSection>
    <LegalSection title="Publisher files and declarations"><p>The production deployment includes an <code>app-ads.txt</code> route ready for the approved publisher ID. Privacy disclosures are updated when advertising is activated. No ad revenue or approval is claimed until it is real.</p></LegalSection>
  </LegalPage>;
}
