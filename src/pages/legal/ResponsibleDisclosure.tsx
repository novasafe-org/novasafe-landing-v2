import { LegalLayout } from "@/components/site/LegalLayout";
import { P, L } from "./_sections";
export default () => (
  <LegalLayout title="Responsible Disclosure" updated="December 29, 2026" intro="We deeply value the work of security researchers. This policy guarantees safe-harbor for good-faith reports."
    sections={[
      { id: "scope", title: "1. In scope", body: <L items={["*.novasafe.io","NovaSafe mobile applications","Official browser extensions"]} /> },
      { id: "out", title: "2. Out of scope", body: <L items={["Denial-of-service attacks","Social engineering of NovaSafe staff or customers","Physical attacks on offices or datacenters","Findings from automated scanners without proof of exploitability"]} /> },
      { id: "safe", title: "3. Safe harbor", body: <P>We will not initiate legal action against researchers who follow this policy in good faith. Acting in good faith includes not accessing, modifying, or destroying user data beyond what is required to demonstrate the vulnerability.</P> },
      { id: "rewards", title: "4. Rewards", body: <P>We do not currently run a paid bug bounty programme.</P> },
      { id: "submit", title: "5. How to submit", body: <P>Email support@novasafe.io with the steps to reproduce the issue and its impact.</P> },
    ]} />
);
