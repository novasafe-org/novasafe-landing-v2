import { DocsLayout } from "@/components/site/DocsLayout";
import { docsNav } from "./_nav";
import { Link } from "react-router-dom";

export default () => (
  <DocsLayout nav={docsNav} title="Documentation" lede="Guides for setting up and using NovaSafe.">
    <p>Pick a path:</p>
    <ul className="ml-5 list-disc space-y-2">
      <li><Link to="/docs/getting-started" className="text-primary hover:underline">Getting started</Link> — Create your first vault.</li>
      <li><Link to="/docs/migration" className="text-primary hover:underline">Migration</Link> — Move from another provider.</li>
    </ul>
  </DocsLayout>
);
