import { useEffect } from "react";
import { PageShell } from "@/components/site/PageShell";
import { PasswordGenerator } from "@/components/resources/PasswordGenerator";

const PAGE_TITLE = "Strong Password Generator — NovaSafe";
const PAGE_DESCRIPTION =
  "Generate strong, random passwords instantly with NovaSafe's secure online password generator. Everything runs in your browser — generated passwords are not sent to NovaSafe.";

export default function PasswordGeneratorPage() {
  useEffect(() => {
    document.title = PAGE_TITLE;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", PAGE_DESCRIPTION);
    return () => {
      document.title = "NovaSafe — Encrypted Password Manager";
      if (meta) {
        meta.setAttribute(
          "content",
          "NovaSafe is a password manager for passwords, authenticator codes, secure notes and cards, with AES-256-GCM encrypted storage.",
        );
      }
    };
  }, []);

  return (
    <PageShell>
      <PasswordGenerator />
    </PageShell>
  );
}
