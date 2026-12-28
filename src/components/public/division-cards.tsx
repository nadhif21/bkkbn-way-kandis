"use client";

import Link from "next/link";
import { useState } from "react";

type Card = {
  key: string;
  title: string;
  division: string;
  inputHref: string;
  viewHref?: string;
  description?: string;
};

export function DivisionCards({
  divisions,
  cards,
  welcome,
}: {
  divisions: readonly { value: string; label: string }[];
  cards: Card[];
  welcome: React.ReactNode;
}) {
  const [division, setDivision] = useState(divisions[0]?.value ?? "tpk");
  const visible = cards.filter((card) => card.division === division);

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:grid-rows-[1fr_auto]">
      <div className="order-1 lg:col-span-5 lg:row-start-1 [&>div]:h-full">{welcome}</div>

      <div className="order-2 lg:col-span-5 lg:row-start-2">
        <div className="h-full rounded-xl border border-[#c0c8c3] bg-white p-6">
          <p className="text-sm font-semibold text-[#161d19]">Pilih Divisi</p>
          <div className="mt-3 flex flex-col gap-2" role="group" aria-label="Pilih divisi">
            {divisions.map((item) => {
              const active = item.value === division;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDivision(item.value)}
                  className={`inline-flex min-h-11 w-full items-center gap-2 rounded-lg border px-4 py-2 text-left text-sm font-semibold ${
                    active
                      ? "border-[#97472e] bg-[#fe997a] text-[#772f18]"
                      : "border-[#c0c8c3] bg-white text-[#404945] hover:bg-[#eff5ef]"
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {active ? "radio_button_checked" : "radio_button_unchecked"}
                  </span>
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div
        className={`order-3 grid gap-4 lg:col-span-7 lg:col-start-6 lg:row-start-1 ${
          visible.length === 1 ? "grid-rows-1" : "auto-rows-fr"
        }`}
      >
          {visible.map((card) => {
            const single = visible.length === 1;
            return (
              <article
                key={card.key}
                className={`flex h-full rounded-xl border border-[#c0c8c3] bg-white ${
                  single
                    ? "flex-col p-6 sm:p-8"
                    : "flex-col justify-center gap-4 p-5 xl:flex-row xl:items-center xl:justify-between"
                }`}
              >
                <div className={single ? "" : "flex min-w-0 items-center gap-4"}>
                  <span
                    className={`flex shrink-0 items-center justify-center rounded-lg bg-[#eff5ef] text-[#2d5a4c] ${
                      single ? "size-14" : "size-11"
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined ${single ? "text-[30px]" : ""}`}
                      aria-hidden="true"
                    >
                      {card.key === "kb" ? "calendar_month" : card.key === "tpk" ? "groups" : "assignment"}
                    </span>
                  </span>
                  <h3
                    className={`font-heading font-semibold text-[#161d19] ${
                      single ? "mt-6 text-2xl leading-8" : "text-lg leading-6"
                    }`}
                  >
                    {card.title}
                  </h3>
                  {single && card.description ? (
                    <p className="mt-3 max-w-xl text-base leading-6 text-[#404945]">{card.description}</p>
                  ) : null}
                </div>
                <div className={`grid shrink-0 grid-cols-2 gap-2 ${single ? "mt-auto pt-8" : "xl:w-[332px]"}`}>
                  <Link
                    href={card.inputHref}
                    className={`inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg bg-[#134235] px-4 text-sm font-semibold text-white hover:bg-[#2d5a4c] ${
                      card.viewHref ? "" : "col-span-2"
                    }`}
                  >
                    Mulai Mendata
                  </Link>
                  {card.viewHref ? (
                    <Link
                      href={card.viewHref}
                      className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg border border-[#134235] bg-white px-4 text-sm font-semibold text-[#134235] hover:bg-[#eff5ef]"
                    >
                      Lihat Data Keluarga
                    </Link>
                  ) : null}
                </div>
              </article>
            );
          })}
      </div>

      <div className="order-4 flex flex-col gap-4 rounded-xl border border-[#003f5a] bg-[#003f5a] p-6 text-white sm:flex-row sm:items-center sm:justify-between lg:col-span-7 lg:col-start-6 lg:row-start-2">
        <div className="flex items-start gap-4">
          <span className="material-symbols-outlined mt-0.5 text-[28px] text-[#9acced]" aria-hidden="true">description</span>
          <div>
            <h2 className="font-heading text-xl font-semibold">Laporan</h2>
            <p className="mt-1 text-sm text-[#dce4df]">Lihat, cetak, dan unduh laporan dalam format PDF atau Excel.</p>
          </div>
        </div>
        <Link
          href="/laporan"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-[#003f5a] hover:bg-[#eff5ef]"
        >
          Buka Laporan
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
        </Link>
      </div>
    </div>
  );
}
