import { DocsLayout } from "@/components/site/DocsLayout";
import { docsNav } from "./_nav";

export default () => (
  <DocsLayout nav={docsNav} title="Migration guide" lede="Move your logins from another password manager using a CSV file.">
    <div>
      <h2 className="text-[20px] font-semibold text-ink">1. Export a CSV</h2>
      <p>Use the export option in your current password manager and choose CSV.</p>
    </div>
    <div>
      <h2 className="text-[20px] font-semibold text-ink">2. Import it in NovaSafe</h2>
      <p>Open the import tool in the NovaSafe app, choose the file, and review the items before saving.</p>
    </div>
    <div>
      <h2 className="text-[20px] font-semibold text-ink">3. Delete the file</h2>
      <p>CSV exports are not encrypted. Delete the file from your device once the import is complete.</p>
    </div>
  </DocsLayout>
);
