import type { Metadata } from "next";
import { Suspense } from "react";
import { PostHistory } from "@/components/post-history";
import { PageHeader, Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Post history" };

export default function HistoryPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Post history" description="Every post sent or scheduled from this dashboard, and where each one landed." />
          <Skeleton className="h-96 w-full rounded-xl" />
        </>
      }
    >
      <PostHistory />
    </Suspense>
  );
}
