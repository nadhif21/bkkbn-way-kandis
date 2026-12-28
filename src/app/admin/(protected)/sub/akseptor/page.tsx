import { ModuleListPage } from "@/components/admin/module-page";
import { modules } from "@/lib/modules/definitions";
import type { ListSearchParams } from "@/components/admin/module-list";

export default function Page({ searchParams }: { searchParams: Promise<ListSearchParams> }) {
  return <ModuleListPage definition={modules["acceptors"]} searchParams={searchParams} />;
}
