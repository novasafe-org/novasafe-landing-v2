import type { DocsNavGroup } from "@/components/site/DocsLayout";
export const docsNav: DocsNavGroup[] = [
  { label: "Get started", items: [
    { label: "Introduction", href: "/docs" },
    { label: "Getting started", href: "/docs/getting-started" },
    { label: "Migration guides", href: "/docs/migration" },
  ]},
  { label: "Support", items: [
    { label: "Help Center", href: "/help" },
  ]},
];
