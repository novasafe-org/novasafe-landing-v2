import { PageShell } from "@/components/site/PageShell";
import { PageHero, Section, FeatureCard, CTASection } from "@/components/site/primitives";
import { FileCheck, Shield, Globe, Lock } from "lucide-react";

export default () => (
  <PageShell>
    <PageHero eyebrow="Compliance" title={<>Security practices, <span className="text-gradient-primary">without overstated claims.</span></>} lede="NovaSafe does not currently claim SOC 2 Type II or ISO 27001 certification. The notes below describe design goals, not issued certifications." />
    <Section className="!pt-0">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <FeatureCard icon={FileCheck} title="No SOC 2 claim" desc="We do not claim a SOC 2 Type II report." />
        <FeatureCard icon={Shield} title="No ISO 27001 claim" desc="We do not claim ISO 27001 certification." />
        <FeatureCard icon={Globe} title="GDPR / UK GDPR" desc="Privacy practices designed with these frameworks in mind." />
        <FeatureCard icon={Lock} title="Payments" desc="Card payments are handled by Paddle.com as Merchant of Record." />
        <FeatureCard icon={FileCheck} title="Access logging" desc="Vault access history can be reviewed by account owners." />
        <FeatureCard icon={FileCheck} title="Encryption" desc="Vault contents are encrypted on the device before sync." />
        <FeatureCard icon={Shield} title="Card data" desc="NovaSafe does not store full card numbers." />
        <FeatureCard icon={Globe} title="CCPA / CPRA" desc="California consumer rights are described in our Privacy Policy." />
      </div>
    </Section>
    <CTASection title="Ask about security practices" lede="Questions about encryption, privacy, or billing can be sent through the contact form. We do not offer SOC 2 or ISO reports." primary={{ label: "Contact us", to: "/contact" }} secondary={{ label: "Read security policy", to: "/legal/security" }} />
  </PageShell>
);
