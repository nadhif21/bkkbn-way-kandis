"use client";

import { useCallback, useState, type MouseEvent, type ReactNode } from "react";
import { KbInputDialog, type KbInputPerson } from "./kb-input-dialog";

export function KbRowPopup({
  people,
  children,
}: {
  people: KbInputPerson[];
  children: ReactNode;
}) {
  const [person, setPerson] = useState<KbInputPerson | null>(null);
  const [notice, setNotice] = useState("");
  const close = useCallback(() => setPerson(null), []);
  const saved = useCallback((message: string) => setNotice(message), []);

  function openFrom(target: EventTarget | null) {
    if (!(target instanceof Element)) return;
    if (target.closest("a[data-keep-link]")) return;
    const row = target.closest<HTMLElement>("[data-kb-id]");
    if (!row) return;
    const selected = people.find((item) => item.id === row.dataset.kbId);
    if (selected) setPerson(selected);
  }

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target;
    if (target instanceof Element && target.closest("[data-kb-id]")) setNotice("");
    openFrom(target);
  }

  return (
    <div onClick={handleClick}>
      {notice ? (
        <div role="status" className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          {notice}
        </div>
      ) : null}
      {children}
      <KbInputDialog person={person} onClose={close} onSaved={saved} />
    </div>
  );
}
