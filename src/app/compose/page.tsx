import type { Metadata } from "next";
import { Composer } from "@/components/composer";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "New post" };

export default function ComposePage() {
  return (
    <>
      <PageHeader title="New post" description="Write once and publish to LinkedIn, Facebook, Instagram, TikTok, Pinterest and YouTube." />
      <Composer />
    </>
  );
}
