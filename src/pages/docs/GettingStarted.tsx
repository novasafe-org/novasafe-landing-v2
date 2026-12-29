import { DocsLayout } from "@/components/site/DocsLayout";
import { docsNav } from "./_nav";

export default () => (
  <DocsLayout nav={docsNav} title="Getting started" lede="From sign-up to your first synced credential in under five minutes.">
    <div>
      <h2 className="text-[22px] font-semibold text-ink">1. Create an account</h2>
      <p>Sign up at start.novasafe.io. Choose a strong master password — this is the only credential we cannot recover for you. NovaSafe will generate recovery codes during onboarding; print and store them somewhere safe.</p>
    </div>
    <div>
      <h2 className="text-[22px] font-semibold text-ink">2. Install on your devices</h2>
      <p>Install NovaSafe for Android from <a className="text-primary hover:underline" href="https://play.google.com/store/apps/details?id=io.novasafe.mobile">Google Play</a>, then sign in with the account you just created.</p>
    </div>
    <div>
      <h2 className="text-[22px] font-semibold text-ink">3. Import existing credentials</h2>
      <p>Export your logins from your current password manager as a CSV file, then import that file in NovaSafe.</p>
    </div>
    <div>
      <h2 className="text-[22px] font-semibold text-ink">4. Set up recovery</h2>
      <p>Visit Settings → Recovery and configure at least two of: recovery codes, hardware key, emergency contacts.</p>
    </div>
  </DocsLayout>
);
