import { Composer } from "@/components/composer";

export default function Home() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Create post</h1>
        <p className="text-sm text-muted">Write once and publish to LinkedIn, Facebook, Instagram, TikTok, Pinterest and YouTube.</p>
      </div>
      <Composer />
    </div>
  );
}
