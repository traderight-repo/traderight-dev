import { LegalPage } from "../ui/legal";

export const metadata = { title: "Terms of use · TradeExchange" };

// shortcut: placeholder wording; replace with the lawyer-reviewed text (docs/legal-drafts.md) and bump TERMS_VERSION before launch
export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>TradeExchange is run by TradeRight. It connects licensed electricians who need parts, tools or equipment with members who have them.</p>
      <h2>Who can join</h2>
      <ul>
        <li>You must hold a current electrical licence issued by an Australian state or territory. We check a photo of it before you can use TradeExchange.</li>
        <li>During the beta, anyone in Australia with a current electrical licence can join.</li>
        <li>Keep your licence current. When it expires your account goes back to unverified until you upload the renewed licence.</li>
      </ul>
      <h2>Deals are between members</h2>
      <ul>
        <li>TradeRight is not a party to any sale or hire. We don&apos;t handle payment, hold money or guarantee items.</li>
        <li>You and the other member agree price, condition, payment and pickup directly, and are responsible for meeting safely.</li>
        <li>Items must be lawful to sell and described honestly.</li>
      </ul>
      <h2>Conduct</h2>
      <ul>
        <li>Be accurate in requests, offers and reviews. Don&apos;t harass other members or misuse their contact details.</li>
        <li>Members can report content and exchanges. We may hide content and suspend accounts that break these terms.</li>
      </ul>
      <h2>Contact</h2>
      <p>Questions or disputes: reply to any TradeExchange email.</p>
    </LegalPage>
  );
}
