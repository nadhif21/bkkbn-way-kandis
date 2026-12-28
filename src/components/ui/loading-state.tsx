"use client";

import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  DashboardSkeleton,
  PeriodContentSkeleton,
  PersonnelSkeleton,
  ReportSkeleton,
  SignatureSkeleton,
  TableSkeleton,
} from "./loading-skeleton";

type LoadingContextValue = {
  pending: boolean;
  setTransitionPending: (pending: boolean) => void;
};

const LoadingContext = createContext<LoadingContextValue>({
  pending: false,
  setTransitionPending: () => {},
});

export function useLoadingState() {
  return useContext(LoadingContext);
}

function LoadingStateInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locationKey = `${pathname}?${searchParams.toString()}`;
  const [transitionPending, setTransitionPending] = useState(false);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const linkPending = linkFrom !== null && linkFrom === locationKey;

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;

      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname.includes("/ekspor") || url.pathname.includes("/unduh")) return;
      if (`${url.pathname}${url.search}` === `${window.location.pathname}${window.location.search}`) return;
      setLinkFrom(`${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`);
    }

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!linkPending) return;
    const timer = window.setTimeout(() => setLinkFrom(null), 15000);
    return () => window.clearTimeout(timer);
  }, [linkPending]);

  const updateTransition = useCallback((pending: boolean) => {
    setTransitionPending(pending);
  }, []);

  const value = useMemo(
    () => ({
      pending: transitionPending || linkPending,
      setTransitionPending: updateTransition,
    }),
    [transitionPending, linkPending, updateTransition],
  );

  return <LoadingContext.Provider value={value}>{children}</LoadingContext.Provider>;
}

export function LoadingStateProvider({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <LoadingStateInner>{children}</LoadingStateInner>
    </Suspense>
  );
}

const skeletons = {
  table: TableSkeleton,
  report: ReportSkeleton,
  period: PeriodContentSkeleton,
  cadre: () => <PersonnelSkeleton kind="cadre" />,
  team: () => <PersonnelSkeleton kind="team" />,
  signature: SignatureSkeleton,
  dashboard: DashboardSkeleton,
};

export function LoadingRegion({
  children,
  variant = "table",
  busy = false,
}: {
  children: ReactNode;
  variant?: keyof typeof skeletons;
  busy?: boolean;
}) {
  const { pending: navigating } = useLoadingState();
  const pending = navigating || busy;
  const Skeleton = skeletons[variant];

  return (
    <div className={`relative ${pending ? "min-h-96" : ""}`} aria-busy={pending}>
      <div className={pending ? "invisible" : undefined}>{children}</div>
      {pending ? (
        <div className="absolute inset-0 z-10 overflow-hidden bg-[#f4fbf5]">
          <Skeleton />
        </div>
      ) : null}
    </div>
  );
}
