import { LegalLayout } from "@/components/site/LegalLayout";
import { P } from "./_sections";
export default () => (
  <LegalLayout title="SOC 2" updated="December 29, 2026" intro="NovaSafe does not currently claim a SOC 2 Type II report or ISO 27001 certification."
    sections={[
      { id: "scope", title: "1. Current status", body: <P>We design product and operational controls with common security frameworks in mind. That work is not a certification, and we do not publish an audit report.</P> },
      { id: "auditor", title: "2. Independent reports", body: <P>We do not claim that a Big Four firm or any other auditor has issued a SOC 2 Type II report for NovaSafe.</P> },
      { id: "request", title: "3. Questions", body: <P>Questions about our security practices can be sent to security@novasafe.io.</P> },
    ]} />
);
