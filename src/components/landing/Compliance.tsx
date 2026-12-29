import { Lock, Eye, ShieldCheck, FileCheck2, KeyRound, CreditCard } from "lucide-react";

const items = [
  { icon: Eye, k: "New-device alerts", v: "Review sign-ins from devices you have not used before.", spec: "device trust" },
  { icon: Lock, k: "AES-256-GCM", v: "Authenticated encryption for stored vault secrets.", spec: "AES-256-GCM" },
  { icon: ShieldCheck, k: "Encrypted in transit", v: "Traffic between NovaSafe apps and our servers is protected.", spec: "TLS" },
  { icon: KeyRound, k: "Hashed account passwords", v: "Your account password is stored as a salted hash, not as readable text.", spec: "bcrypt" },
  { icon: FileCheck2, k: "Privacy controls", v: "Designed with GDPR principles in mind. NovaSafe does not claim SOC 2 or ISO 27001 certification.", spec: "not a certification" },
  { icon: CreditCard, k: "Payments by Paddle", v: "Web payments are handled by Paddle.com as Merchant of Record.", spec: "paddle.com" },
];

export const Compliance = () => {
  return (
    <section className="relative bg-background py-28 text-ink">
      <div className="absolute inset-0 -z-0 bg-grid bg-grid-fade opacity-60" />
      <div className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-primary/10 blur-[120px]" />

      <div className="container relative">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-primary backdrop-blur">
            Security
          </span>
          <h2 className="mt-5 text-balance text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl">
            Clear about how your data is protected.
          </h2>
          <p className="mt-5 text-lg text-ink-soft">
            The protections behind your vault, in plain language.
          </p>
        </div>

        <div className="mx-auto mt-16 grid max-w-6xl gap-px overflow-hidden rounded-3xl border border-border bg-border/60 shadow-card sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => (
            <div key={i.k} className="group relative bg-card p-7 transition-colors hover:bg-surface-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
                <i.icon className="h-5 w-5" strokeWidth={1.6} />
              </div>
              <h3 className="mt-5 text-[17px] font-semibold tracking-tight text-ink">{i.k}</h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink-soft">{i.v}</p>
              <div className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-surface-2 px-2 py-0.5 font-mono text-[10.5px] text-ink-soft ring-1 ring-border">
                {i.spec}
              </div>
            </div>
          ))}
        </div>

        <div className="mx-auto mt-12 flex flex-wrap items-center justify-center gap-3 text-[12px] font-medium text-ink-soft">
          {["AES-256-GCM", "TLS", "GDPR principles"].map((b) => (
            <span key={b} className="rounded-full border border-border bg-card px-3 py-1 shadow-xs">
              {b}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};