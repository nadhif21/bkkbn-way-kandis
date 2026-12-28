import { PublicFooter, PublicHeader } from "@/components/public/site-shell";
import { LoadingStateProvider } from "@/components/ui/loading-state";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <LoadingStateProvider>
      <div className="flex min-h-screen flex-col bg-[#f4fbf5]">
        <PublicHeader />
        {children}
        <PublicFooter />
      </div>
    </LoadingStateProvider>
  );
}
