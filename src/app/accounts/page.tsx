import { Suspense } from "react";
import { DirectConnections } from "@/components/direct-connections";
import { UploadPostProfiles } from "@/components/upload-post-profiles";

export default function AccountsPage() {
  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-semibold">Accounts</h1>
        <p className="text-sm text-muted">Connect where your posts go.</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <DirectConnections />
      </Suspense>
      <UploadPostProfiles />
    </div>
  );
}
