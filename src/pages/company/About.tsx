import { PageShell } from "@/components/site/PageShell";
import { PageHero, Section, FeatureCard, CTASection } from "@/components/site/primitives";
import { KeyRound, ShieldCheck, Smartphone } from "lucide-react";

export default () => (
  <PageShell>
    <PageHero
      eyebrow="About NovaSafe"
      title={<>Security software that feels <span className="text-gradient-primary">calm.</span></>}
      lede="NovaSafe is a password manager for people who want their logins, codes, and private notes in one organised place."
    />
    <Section className="!pt-0">
      <div className="mx-auto grid max-w-5xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <FeatureCard icon={KeyRound} title="What we make" desc="A vault for passwords, authenticator codes, secure notes, and cards." />
        <FeatureCard icon={Smartphone} title="Where it works" desc="Android and the web, using the same account." />
        <FeatureCard icon={ShieldCheck} title="How we sell it" desc="A free plan, and Pro billed monthly or yearly with a 30-day refund." />
      </div>
    </Section>
    <CTASection
      title="Get in touch"
      lede="Questions about NovaSafe, your account, or billing? We are happy to help."
      primary={{ label: "Contact us", to: "/contact" }}
      secondary={{ label: "See pricing", to: "/pricing" }}
    />
  </PageShell>
);
