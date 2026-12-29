import { PageShell } from "@/components/site/PageShell";
import { PageHero, Section, SectionHead, FeatureCard, CTASection } from "@/components/site/primitives";
import { Lock, Globe, KeyRound, Smartphone, Fingerprint, CreditCard } from "lucide-react";

const Security = () => (
  <PageShell>
    <PageHero
      eyebrow="Security"
      title={<>How NovaSafe <span className="text-gradient-primary">protects your vault.</span></>}
      lede="A plain-language summary of the protections in NovaSafe today."
    />

    <Section className="!pt-0">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { icon: Lock, title: "AES-256-GCM encryption", desc: "Our servers encrypt passwords, authenticator secrets, notes, and card numbers before storing them, using keys NovaSafe manages." },
          { icon: Globe, title: "Encrypted in transit", desc: "Traffic between NovaSafe apps and our servers is protected with TLS." },
          { icon: KeyRound, title: "Hashed account passwords", desc: "Your account password is stored as a salted bcrypt hash, not as readable text." },
          { icon: Fingerprint, title: "Biometric unlock", desc: "Open the Android app with fingerprint or face unlock on supported devices." },
          { icon: Smartphone, title: "New-device alerts", desc: "Review sign-ins from new devices and manage trusted devices in Settings." },
          { icon: CreditCard, title: "Payments by Paddle", desc: "Web payments are handled by Paddle.com as Merchant of Record. NovaSafe does not store the card you pay with." },
        ].map((f) => <FeatureCard key={f.title} {...f} />)}
      </div>
    </Section>

    <Section>
      <SectionHead
        eyebrow="Certifications"
        title="No certification claims"
        lede="NovaSafe does not hold SOC 2 or ISO 27001 certification, and we have not published an independent audit."
      />
    </Section>

    <CTASection
      title="Questions about security?"
      lede="Read our security policy, or contact us and we will answer directly."
      primary={{ label: "Read security policy", to: "/legal/security" }}
      secondary={{ label: "Contact us", to: "/contact" }}
    />
  </PageShell>
);
export default Security;
