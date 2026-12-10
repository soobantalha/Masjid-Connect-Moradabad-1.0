import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal";

export const metadata: Metadata = { title: "Terms of Use", description: "Terms for using Masjid Connect Moradabad visitor services and verified mosque management." };

export default function TermsPage() {
  return <LegalPage eyebrow="Service agreement" title="Terms of Use" updated="9 December 2026"><p>By using Masjid Connect Moradabad, you agree to these terms. The service is operated by Sooban Talha Technologies for community mosque information and verified administration.</p>
    <LegalSection title="1. Public information"><p>Mosque profiles show records published by verified administrators or calculated planning estimates. A calculated Azaan time is not represented as a mosque-verified Jamaat time. Always confirm important timings with the mosque, especially during Ramadan, severe weather, travel or local timetable changes.</p></LegalSection>
    <LegalSection title="2. No visitor account"><p>Visitors may save preferences locally without registering. Clearing browser or app data may remove favourites and cached timetables. You are responsible for your device, notification permissions and network connection.</p></LegalSection>
    <LegalSection title="3. Mosque Manager verification"><p>Submitting a request does not guarantee approval. Email/Google verification confirms account identity only. The Super Admin independently verifies mosque authority and may reject, request evidence, suspend, revoke or require annual re-verification. Access is limited to the assigned mosque.</p></LegalSection>
    <LegalSection title="4. Acceptable publishing"><p>Mosque Managers must publish accurate, respectful and relevant timings, events and announcements. Do not misuse emergency notifications, upload unlawful content, attempt cross-mosque access, share passwords or verification links, scrape private records or interfere with the service. We may suspend access to protect the community and investigate abuse.</p></LegalSection>
    <LegalSection title="5. Events and third-party locations"><p>Mosque events and global city events have different organisers. Check the organiser before attending. Google Maps navigation and calendar links are third-party services and may be subject to their own availability and terms.</p></LegalSection>
    <LegalSection title="6. Notifications"><p>Push delivery depends on device permissions, connectivity and Firebase Cloud Messaging. Do not rely on push notifications as the sole alert for a time-critical prayer or emergency. Local scheduling must be separately configured and tested for such use.</p></LegalSection>
    <Lawful />
    <LegalSection title="8. Availability and changes"><p>We aim to keep information useful and available but do not promise uninterrupted service or error-free records. Features, supported cities and these terms may change. Continued use after an update means you accept the revised terms.</p></LegalSection>
    <LegalSection title="9. Contact"><p>Questions about verification, account recovery, privacy or these terms should be directed to Sooban Talha Technologies through the official production support channel.</p></LegalSection>
  </LegalPage>;
}

function Lawful() { return <LegalSection title="7. Intellectual property and acceptable use"><p>The original Masjid Connect name, logo, interface and source materials are protected by applicable rights. Do not misrepresent affiliation with a mosque, Sooban Talha Technologies or a religious authority. Open-source components remain governed by their respective licences.</p></LegalSection>; }
