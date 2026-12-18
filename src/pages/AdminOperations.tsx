import { useEffect, useMemo, useState } from "react";
import { apiRequest, uploadFilesWithProgress } from "../data/mongodb-api";

type Row = Record<string, unknown>;
const box = "border border-[#e8e2ea] bg-white p-5 sm:p-6";
const field = "h-10 border-b border-[#dcd6de] px-1 text-xs outline-none focus:border-[#43224e]";

export function AdminOperations({ section }: { section: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [content, setContent] = useState<Row>({});
  const [files, setFiles] = useState<FileList | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const galleryPreviews = useMemo(() => Array.from(files ?? []).map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => galleryPreviews.forEach((url) => URL.revokeObjectURL(url)), [galleryPreviews]);
  const [storageConfigured, setStorageConfigured] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Row | null>(null);
  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    const url = section === "Orders" ? `/admin/orders?q=${encodeURIComponent(query)}` : section === "Customers" ? `/admin/customers?q=${encodeURIComponent(query)}` : section === "Gallery" ? "/admin/gallery" : section === "Sales reports" ? "/admin/reports/sales" : "/admin/content";
    apiRequest<Record<string, unknown>>(url).then((result) => {
      if (!alive) return;
      setRows(Array.isArray(result.items) ? result.items as Row[] : []);
      if (typeof result.storageConfigured === "boolean") setStorageConfigured(result.storageConfigured);
      if (result.content && typeof result.content === "object") setContent(result.content as Row);
    }).catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : "Could not load this section."); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [section, query, refresh]);

  async function patchOrder(row: Row, key: "status" | "paymentStatus", value: string) {
    setMessage(""); setError("");
    try { await apiRequest(`/admin/orders/${String(row._id)}`, { method: "PATCH", body: JSON.stringify({ [key]: value }) }); setMessage("Order updated."); setRefresh((n) => n + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update order."); }
  }
  async function uploadGallery(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!files?.length) return;
    if (files.length > 12) { setError("Choose no more than 12 images at a time."); return; }
    const selected = Array.from(files);
    if (selected.some((file) => file.size > 8 * 1024 * 1024)) { setError("Each image must be 8 MB or smaller."); return; }
    if (selected.some((file) => !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type))) { setError("Choose JPEG, PNG, WebP, or AVIF image files."); return; }
    const body = new FormData(); Array.from(files).forEach((file) => body.append("images", file));
    setError(""); setMessage("");
    setUploadProgress(0);
    try { await uploadFilesWithProgress("/admin/gallery", body, setUploadProgress); setFiles(null); setMessage("Gallery images uploaded."); setRefresh((n) => n + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Upload failed."); }
    finally { setUploadProgress(null); }
  }
  async function removeGallery(row: Row) {
    if (!window.confirm("Delete this gallery image?")) return;
    try { await apiRequest(`/admin/gallery/${String(row._id)}`, { method: "DELETE" }); setRefresh((n) => n + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete image."); }
  }
  async function saveGalleryField(row: Row, fieldName: "altText" | "caption", value: string) {
    try { await apiRequest(`/admin/gallery/${String(row._id)}`, { method: "PATCH", body: JSON.stringify({ [fieldName]: value }) }); setMessage("Gallery details saved."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save gallery details."); }
  }
  async function toggleCustomer(row: Row) {
    const active = Boolean(row.isActive);
    if (!window.confirm(`${active ? "Suspend" : "Restore"} this customer account?`)) return;
    try { await apiRequest(`/admin/customers/${String(row._id)}`, { method: "PATCH", body: JSON.stringify({ isActive: !active }) }); setRefresh((n) => n + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update the customer."); }
  }
  async function saveContent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    try { await apiRequest("/admin/content", { method: "PATCH", body: JSON.stringify(content) }); setMessage("Website content saved."); window.dispatchEvent(new Event("wattamwar-content-updated")); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save content."); }
  }

  const heading = section;
  return <section className={box}>
    <p className="text-[9px] font-semibold tracking-[0.16em] text-[#846a8e]">STORE MANAGEMENT</p>
    <div className="mt-1 flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-serif text-3xl text-[#29242b]">{heading}</h2><p className="mt-1 text-xs text-[#716a75]">Live data from the protected Wattamwar store API.</p></div>{["Orders", "Customers"].includes(section) && <input aria-label={`Search ${section}`} value={query} onChange={(e) => setQuery(e.currentTarget.value)} placeholder="Search records" className={`${field} w-56`} />}</div>
    {error && <p role="alert" className="mt-4 border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</p>}{message && <p role="status" className="mt-4 border border-green-200 bg-green-50 p-3 text-xs text-green-800">{message}</p>}
    {loading ? <p className="mt-6 animate-pulse text-xs text-[#827985]">Loading {section.toLowerCase()}…</p> : section === "Orders" ? <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[780px] text-left text-xs"><thead className="bg-[#f7f4f8]"><tr>{["Order", "Customer", "Items", "Total", "Payment", "Status"].map((s) => <th key={s} className="p-3 text-[10px]">{s}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={String(row._id)} className="border-t border-[#eeeaf0]"><td className="p-3"><button type="button" onClick={() => setSelectedOrder(selectedOrder?._id === row._id ? null : row)} className="text-left text-[#43224e] underline">{String(row.orderNumber)}</button><small className="mt-1 block text-[#827985]">{new Date(String(row.createdAt)).toLocaleDateString()}</small></td><td className="p-3">{String(row.customerName)}<small className="block text-[#827985]">{String(row.email)}</small></td><td className="p-3">{Array.isArray(row.items) ? row.items.map((item: Row) => `${String(item.name)} ×${String(item.quantity)}`).join(", ") : "—"}</td><td className="p-3">₹{Number(row.subtotal).toLocaleString("en-IN")}</td><td className="p-3">{String(row.paymentStatus)}<small className="block text-[#827985]">{String(row.paymentMethod)} checkout</small></td><td className="p-3"><select aria-label={`Update ${String(row.orderNumber)} status`} value={String(row.status)} onChange={(e) => void patchOrder(row, "status", e.currentTarget.value)} className="border border-[#e8e2ea] bg-white p-2">{["pending", "confirmed", "processing", "ready", "completed", "cancelled"].map((s) => <option key={s}>{s}</option>)}</select></td></tr>)}</tbody></table>{selectedOrder && <aside className="mt-4 border border-[#e8e2ea] bg-[#fcfbfc] p-4 text-xs"><div className="flex justify-between gap-3"><h3 className="font-serif text-xl">Order {String(selectedOrder.orderNumber)}</h3><button onClick={() => setSelectedOrder(null)} className="text-[#43224e] underline">Close</button></div><p className="mt-2">{String(selectedOrder.customerName)} · {String(selectedOrder.email)} · {String(selectedOrder.phone)}</p><p className="mt-1 text-[#716a75]">{String(selectedOrder.address || "No address provided")}</p>{Array.isArray(selectedOrder.items) && selectedOrder.items.map((item: Row) => <p key={`${String(item.code)}:${String(item.size)}`} className="mt-2">{String(item.name)} · {String(item.code)} · Qty {String(item.quantity)}{item.size ? ` · Size ${String(item.size)}` : ""} · ₹{Number(item.unitPrice).toLocaleString("en-IN")}</p>)}{Boolean(selectedOrder.customerNote) && <p className="mt-2 border-t pt-2">Customer note: {String(selectedOrder.customerNote)}</p>}</aside>}{rows.length === 0 && <p className="p-6 text-center text-xs text-[#827985]">No orders found.</p>}</div>
      : section === "Customers" ? <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs"><thead className="bg-[#f7f4f8]"><tr>{["Customer", "Email", "Phone", "Last sign-in", "Joined", "Account"].map((s) => <th key={s} className="p-3 text-[10px]">{s}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={String(row._id)} className="border-t border-[#eeeaf0]"><td className="p-3">{String(row.name)}</td><td className="p-3">{String(row.email)}</td><td className="p-3">{String(row.phone)}</td><td className="p-3">{row.lastLoginAt ? new Date(String(row.lastLoginAt)).toLocaleDateString() : "Never"}</td><td className="p-3">{new Date(String(row.createdAt)).toLocaleDateString()}</td><td className="p-3"><button type="button" onClick={() => void toggleCustomer(row)} className="text-[#43224e] underline">{row.isActive ? "Suspend" : "Restore"}</button></td></tr>)}</tbody></table>{rows.length === 0 && <p className="p-6 text-center text-xs text-[#827985]">No customer accounts yet. Guest orders are visible in Orders.</p>}</div>
      : section === "Gallery" ? <><form onSubmit={(e) => void uploadGallery(e)} className="mt-5 flex flex-wrap items-center gap-3 border border-dashed border-[#d8c6a1] bg-[#fcfbfc] p-4"><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={(e) => setFiles(e.currentTarget.files)} className="min-w-0 flex-1 text-xs"/><button disabled={!storageConfigured || uploadProgress !== null} className="min-h-10 bg-[#43224e] px-4 text-xs text-white disabled:opacity-50">Upload images</button></form><p className="mt-2 text-[10px] text-[#827985]">{storageConfigured ? "Cloudinary storage is connected. JPEG, PNG, WebP, or AVIF up to 8 MB each; up to 12 per upload." : "Cloudinary is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to .env.server, then restart the backend to enable uploads."}</p>{galleryPreviews.length > 0 && <div className="mt-4"><p className="mb-2 text-[10px] text-[#625a65]">Selected image previews</p><div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{galleryPreviews.map((url, index) => <img key={url} src={url} alt={files?.[index]?.name ?? "Selected gallery image"} className="aspect-square w-full border border-[#e8e2ea] bg-white object-contain"/>)}</div></div>}{uploadProgress !== null && <div className="mt-4 grid gap-1" role="status" aria-live="polite"><div className="flex justify-between text-[10px]"><span>Uploading securely…</span><span>{uploadProgress}%</span></div><progress value={uploadProgress} max={100} className="h-2 w-full accent-[#43224e]"/></div>}<div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{rows.map((row) => <figure key={String(row._id)} className="border border-[#e8e2ea] p-2"><img src={String(row.url)} alt={String(row.altText)} className="aspect-square w-full object-cover"/><label className="mt-2 grid gap-1 text-[9px]">Alt text<input defaultValue={String(row.altText)} onBlur={(e) => { if (e.currentTarget.value !== row.altText) void saveGalleryField(row, "altText", e.currentTarget.value); }} className="border-b p-1 text-[10px]"/></label><label className="mt-2 grid gap-1 text-[9px]">Caption<input defaultValue={String(row.caption ?? "")} onBlur={(e) => { if (e.currentTarget.value !== row.caption) void saveGalleryField(row, "caption", e.currentTarget.value); }} className="border-b p-1 text-[10px]"/></label><figcaption className="flex items-center justify-between gap-2 p-2 text-[10px]"><span>{row.isPublished ? "Published" : "Hidden"}</span><button type="button" onClick={() => void removeGallery(row)} className="text-red-700">Delete</button></figcaption></figure>)}</div>{!rows.length && <p className="py-7 text-center text-xs text-[#827985]">No uploaded gallery items yet.</p>}</>
      : section === "Sales reports" ? <><p className="mt-4 text-xs text-[#716a75]">Paid totals only. Unpaid orders are excluded.</p><div className="mt-4 grid gap-3 sm:grid-cols-3">{rows.map((row) => <article key={String(row._id)} className="border border-[#eeeaf0] bg-[#fcfbfc] p-4"><p className="text-xs text-[#716a75]">{String(row._id)}</p><p className="mt-2 font-serif text-2xl">₹{Number(row.revenue).toLocaleString("en-IN")}</p><p className="text-[10px] text-[#827985]">{String(row.orders)} paid orders</p></article>)}</div>{!rows.length && <p className="py-7 text-center text-xs text-[#827985]">No paid orders in this period.</p>}</>
      : <form onSubmit={(e) => void saveContent(e)} className="mt-5 grid gap-4 sm:grid-cols-2">{[["announcement", "Announcement"], ["heroEyebrow", "Hero eyebrow"], ["heroTitle", "Hero title"], ["heroDescription", "Hero description"], ["newsletterTitle", "Newsletter title"], ["newsletterDescription", "Newsletter description"]].map(([key, label]) => <label key={key} className="grid gap-1 text-[10px] text-[#625a65]">{label}{key.toLowerCase().includes("description") ? <textarea value={String(content[key] ?? "")} onChange={(e) => setContent({ ...content, [key]: e.currentTarget.value })} rows={3} className="border-b border-[#dcd6de] p-2 text-xs"/> : <input value={String(content[key] ?? "")} onChange={(e) => setContent({ ...content, [key]: e.currentTarget.value })} className={field}/>}</label>)}<button className="min-h-10 bg-[#43224e] px-4 text-xs text-white sm:col-span-2 sm:justify-self-start">Save website content</button></form>}
  </section>;
}
