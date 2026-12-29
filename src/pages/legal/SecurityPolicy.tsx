import { LegalLayout } from "@/components/site/LegalLayout";
import { P, L } from "./_sections";
export default () => (
  <LegalLayout
    title="Security Policy"
    updated="December 29, 2026"
    intro="This policy summarises the main controls NovaSafe uses to protect your vault and account. We update it when those controls materially change."
    sections={[
      { id: "crypto", title: "Encryption", body: <L items={[
        "Our servers encrypt passwords, authenticator secrets, secure notes, and card numbers with AES-256-GCM before storing them.",
        "NovaSafe manages the encryption keys. NovaSafe is not a zero-knowledge service.",
        "Traffic between NovaSafe apps and our servers is protected with TLS.",
        "Account passwords are stored as salted bcrypt hashes.",
      ]} /> },
      { id: "access", title: "Account protection", body: <P>You can use biometric unlock on supported mobile devices, review sign-ins from new devices, and manage trusted devices from your account settings.</P> },
      { id: "infra", title: "Infrastructure", body: <P>NovaSafe operates its primary infrastructure on Amazon Web Services in India.</P> },
      { id: "sdlc", title: "Software development", body: <P>Changes to our web applications are scanned automatically for exposed secrets and known vulnerabilities in their dependencies.</P> },
      { id: "incidents", title: "Incident response", body: <P>If a security incident affects your data, we will notify affected customers without undue delay.</P> },
      { id: "certifications", title: "Certifications", body: <P>NovaSafe does not hold SOC 2 or ISO 27001 certification, and we have not published an independent audit.</P> },
      { id: "contact", title: "Contact", body: <P>Report security issues to support@novasafe.io.</P> },
    ]} />
);
