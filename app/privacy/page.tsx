import { LegalPage } from "../ui/legal";

export const metadata = { title: "Privacy policy · TradeExchange" };

// shortcut: placeholder wording; replace with the lawyer-reviewed text (docs/legal-drafts.md) and bump TERMS_VERSION before launch
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <h2>What we collect</h2>
      <ul>
        <li>Your name, email, mobile number, home suburb and licence number when you register.</li>
        <li>A photo of your licence, only until we&apos;ve checked it. We delete the photo when we verify you.</li>
        <li>After verification we keep your licence number, its expiry date, when you were verified and by whom.</li>
        <li>Your requests, offers, messages, reviews, reports and feedback.</li>
      </ul>
      <h2>Who sees it</h2>
      <ul>
        <li>Other members see your name, suburb, verified status, ratings and completed exchanges. Never your phone, email or address.</li>
        <li>You choose what to share in a private chat after an offer is accepted.</li>
        <li>TradeRight admins see your details to verify you, handle reports and run the pilot.</li>
        <li>We use service providers to host the app, send email and record errors. We don&apos;t sell your information.</li>
      </ul>
      <h2>Your choices</h2>
      <p>You can ask to see, correct or delete your information by replying to any TradeExchange email. We handle personal information under the Australian Privacy Principles.</p>
    </LegalPage>
  );
}
