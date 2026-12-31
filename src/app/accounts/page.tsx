import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectConnections } from "@/components/direct-connections";
import { PageHeader, Skeleton } from "@/components/ui";
import { UploadPostProfiles } from "@/components/upload-post-profiles";

export const metadata: Metadata = { title: "Accounts" };

export default function AccountsPage() {
  return (
    <>
      <PageHeader title="Accounts" description="Manage where your posts are published: direct connections and Upload-Post profiles." />
      <div className="space-y-6">
        <Suspense fallback={<Skeleton className="h-48 w-full rounded-xl" />}>
          <DirectConnections />
        </Suspense>
        <UploadPostProfiles />
      </div>
    </>
  );
}
