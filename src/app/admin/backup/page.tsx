"use client";
import { useState } from "react";
import { BRAND } from "@/lib/brand";
import toast from "react-hot-toast";

export default function BackupPage() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const todayStr = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState("");

  const download = async () => {
    setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/admin/backup", { cache: "no-store" });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || "Failed");
      const blob = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${BRAND.slug}-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setMsg("Backup downloaded. Keep it somewhere safe (Google Drive / pen drive).");
    } catch (e: any) { setMsg(e.message || "Failed"); }
    setBusy(false);
  };

  const handleDeleteByDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmText.trim().toUpperCase() !== "DELETE") {
      toast.error('Type DELETE to confirm');
      return;
    }
    setDeleting(true);
    setDeleteMsg("");
    try {
      const r = await fetch("/api/admin/delete-by-date", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate,
          endDate,
          confirm: "DELETE_BY_DATE",
        }),
      });
      const json = await r.json().catch(() => ({}));
      if (!r.ok || !json.success) {
        throw new Error(json.message || "Delete failed");
      }
      setConfirmText("");
      const summary = `Deleted ${json.deletedOrders ?? 0} orders, ${json.deletedReports ?? 0} Z-reports, ${json.deletedExpenses ?? 0} expenses.`;
      setDeleteMsg(summary);
      toast.success(summary);
    } catch (err: any) {
      const message = err?.message || "Delete failed";
      setDeleteMsg(message);
      toast.error(message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto space-y-6">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Data Backup</h1>
        <p className="text-sm text-gray-600">
          Every night at 2:00 AM the system saves a full copy (orders, menu, inventory, invoice numbers, audit log) to a private Supabase Storage bucket
          called <b>backups</b> and keeps the last 30 days. You can also download a copy yourself any time.
        </p>
        <button onClick={download} disabled={busy} className="rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white disabled:opacity-50">
          {busy ? "Preparing…" : "⬇ Download full backup now"}
        </button>
        {msg && <p className="text-sm text-gray-700">{msg}</p>}
      </div>

      <form onSubmit={handleDeleteByDate} className="rounded-2xl border border-red-200 bg-red-50/60 p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-red-900">Delete Past Data by Date (Owner Only)</h2>
          <p className="text-xs text-red-800/80 mt-1">
            Permanently removes settled/non-active orders, daily expenses, and day-end Z-reports within the selected business dates. Active kitchen/table orders and invoice sequence remain untouched.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs font-bold text-gray-700">
            From Date
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-medium"
            />
          </label>
          <label className="text-xs font-bold text-gray-700">
            To Date
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-medium"
            />
          </label>
        </div>

        <label className="block text-xs font-bold text-gray-700">
          Type <span className="font-mono text-red-700">DELETE</span> to confirm
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            className="mt-1 w-full rounded-xl border border-red-300 bg-white px-3 py-2 text-sm font-mono font-bold outline-none focus:border-red-600"
          />
        </label>

        <button
          type="submit"
          disabled={deleting || confirmText.trim().toUpperCase() !== "DELETE"}
          className="rounded-xl bg-red-600 hover:bg-red-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50 transition"
        >
          {deleting ? "Deleting…" : "Delete Data in Range"}
        </button>

        {deleteMsg && <p className="text-xs font-semibold text-red-900">{deleteMsg}</p>}
      </form>
    </div>
  );
}
