// Re-mounts on every navigation: a short fade so page changes don't feel abrupt.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
