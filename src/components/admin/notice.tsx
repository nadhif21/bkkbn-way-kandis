const messages: Record<string, string> = {
  ditambahkan: "Data berhasil ditambahkan.",
  diubah: "Perubahan berhasil disimpan.",
  dihapus: "Data berhasil dihapus.",
  dipulihkan: "Data berhasil dipulihkan.",
  diarsipkan: "Laporan berhasil disimpan ke arsip.",
  diunggah: "Berkas berhasil diunggah.",
};

export function Notice({ code }: { code?: string | string[] }) {
  const key = Array.isArray(code) ? code[0] : code;
  if (!key || !messages[key]) return null;
  return (
    <div role="status" className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
      {messages[key]}
    </div>
  );
}

export function ErrorNotice({ message }: { message: string }) {
  return (
    <div role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
      {message}
    </div>
  );
}
