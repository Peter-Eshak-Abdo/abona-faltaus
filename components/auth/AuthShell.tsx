import type { ReactNode } from "react";
import Image from "next/image";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";

/** Sign in, sign up, forgotten and new password: one narrow card under the site's header. */
export default function AuthShell({ title, backHref, children }: { title: string; backHref?: string; children: ReactNode }) {
  return (
    <>
      <PageHeader title={title} width="sm" backHref={backHref} />
      <PageShell width="sm" className="grid gap-4">
        <Image src="/images/logo.webp" alt="" width={80} height={80} className="mx-auto size-20 rounded-full border border-border" />
        <SurfaceCard className="space-y-4">{children}</SurfaceCard>
      </PageShell>
    </>
  );
}
