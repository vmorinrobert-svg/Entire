import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Film,
  Loader2,
  RefreshCw,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ClientOrderItem } from '../types/voice';

interface ClientOrderPortalProps {
  onLoadOrderIntoMaker?: (payload: { text: string; title: string }) => void;
  compactTopSpacing?: boolean;
}

const ORDER_CATEGORIES = [
  { label: 'দোকান / পণ্যের বিজ্ঞাপন (৫০০ টাকা)', defaultAmount: 500 },
  { label: 'বাচ্চার নামের ছড়া ভিডিও (২০০ টাকা)', defaultAmount: 200 },
  { label: 'স্কুল ভর্তি বিজ্ঞাপন (৫০০ টাকা)', defaultAmount: 500 },
  { label: 'হারানো / অভিযোগ ভিডিও (৩০০ টাকা)', defaultAmount: 300 },
  { label: 'ইসলামিক ওয়াজ / গল্প ভিডিও (৪০০ টাকা)', defaultAmount: 400 },
];

export function ClientOrderPortal({
  onLoadOrderIntoMaker,
  compactTopSpacing = false,
}: ClientOrderPortalProps) {
  const [orders, setOrders] = useState<ClientOrderItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [filterStatus, setFilterStatus] = useState<'all' | ClientOrderItem['status']>('all');

  // Customer order form
  const [customerName, setCustomerName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [shopName, setShopName] = useState<string>('');
  const [category, setCategory] = useState<string>(ORDER_CATEGORIES[0].label);
  const [amountBdt, setAmountBdt] = useState<number>(500);
  const [bKashTrxId, setBKashTrxId] = useState<string>('');
  const [brief, setBrief] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [orderNotice, setOrderNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Creator delivery drafts per order id
  const [deliveryDrafts, setDeliveryDrafts] = useState<Record<string, { url: string; note: string }>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/orders');
      const json = (await res.json()) as { orders?: ClientOrderItem[] };
      if (res.ok && Array.isArray(json.orders)) {
        setOrders(json.orders);
      }
    } catch {
      // ignore offline
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !brief.trim()) {
      setOrderNotice({
        ok: false,
        text: 'অনুগ্রহ করে কাস্টমারের নাম এবং কী ভিডিও লাগবে তা লিখুন।',
      });
      return;
    }
    setIsSubmitting(true);
    setOrderNotice(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          phone,
          shopName,
          category,
          brief,
          amountBdt,
          bKashTrxId,
        }),
      });
      const json = (await res.json()) as { order?: ClientOrderItem; error?: string };
      if (!res.ok || !json.order) {
        throw new Error(json.error || 'অর্ডার জমা দেওয়া যায়নি।');
      }
      setOrders((prev) => [json.order!, ...prev]);
      setCustomerName('');
      setPhone('');
      setShopName('');
      setBKashTrxId('');
      setBrief('');
      setOrderNotice({
        ok: true,
        text: `✅ অর্ডার সফলভাবে জমা হয়েছে (Order ID: ${json.order.id})! ভিডিও রেডি হলে এই সাইটেই ডেলিভারি দেখা যাবে।`,
      });
    } catch (err) {
      setOrderNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'অর্ডার ব্যর্থ হয়েছে।',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateDelivery = async (
    orderId: string,
    status: ClientOrderItem['status']
  ) => {
    const draft = deliveryDrafts[orderId] || { url: '', note: '' };
    setUpdatingId(orderId);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          deliveryVideoUrl: draft.url,
          deliveryNote: draft.note || (status === 'delivered' ? 'ভিডিও সাইটে ডেলিভারি দেওয়া হয়েছে' : ''),
        }),
      });
      const json = (await res.json()) as { order?: ClientOrderItem };
      if (res.ok && json.order) {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? json.order! : o)));
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const visibleOrders = orders.filter((o) =>
    filterStatus === 'all' ? true : o.status === filterStatus
  );

  return (
    <section
      id="client-orders"
      className={`space-y-6 ${compactTopSpacing ? 'mt-0' : 'mt-10'}`}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.35fr]">
        {/* Left: Customer Self-Service Order + bKash TrxID */}
        <article className="studio-card p-5 sm:p-6">
          <div className="flex items-center gap-3 border-b border-slate-200/80 pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                ক্লায়েন্ট অর্ডার ফর্ম (Entirebazar)
              </h2>
              <p className="text-xs text-slate-600">
                WhatsApp এ যাওয়া লাগবে না — সাইটেই অর্ডার ও বিকাশ পেমেন্ট দিন
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmitOrder(e)} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  কাস্টমারের নাম *
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="যেমন: করিম মিয়া"
                  className="studio-input min-h-[42px] px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">ফোন নম্বর</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017..."
                  className="studio-input min-h-[42px] px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  দোকান / প্রতিষ্ঠানের নাম
                </label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="যেমন: Entirebazar Fashion"
                  className="studio-input min-h-[42px] px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">ভিডিও ধরন</label>
                <select
                  value={category}
                  onChange={(e) => {
                    const selected = ORDER_CATEGORIES.find((c) => c.label === e.target.value);
                    setCategory(e.target.value);
                    if (selected) setAmountBdt(selected.defaultAmount);
                  }}
                  className="studio-input min-h-[42px] bg-white px-3 text-xs font-semibold"
                >
                  {ORDER_CATEGORIES.map((c) => (
                    <option key={c.label} value={c.label}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                কী ভিডিও লাগবে বিস্তারিত বলুন *
              </label>
              <textarea
                rows={3}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                placeholder="যেমন: আমার দোকানের পাঞ্জাবি ও শাড়ির ৫০০ টাকার অফারের ৩০ সেকেন্ডের ভিডিও লাগবে..."
                className="studio-input p-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-rose-900">
                  বিকাশ TrxID (Payment)
                </label>
                <input
                  type="text"
                  value={bKashTrxId}
                  onChange={(e) => setBKashTrxId(e.target.value)}
                  placeholder="যেমন: BL98X72K1"
                  className="studio-input font-mono-num min-h-[40px] bg-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-rose-900">টাকার পরিমাণ (৳)</label>
                <input
                  type="number"
                  min={50}
                  value={amountBdt}
                  onChange={(e) => setAmountBdt(Number(e.target.value) || 200)}
                  className="studio-input font-mono-num min-h-[40px] bg-white px-3 text-sm font-bold"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-studio-primary min-h-[48px] w-full text-sm font-bold"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              )}
              <span>অর্ডার কনফার্ম করুন</span>
            </button>

            {orderNotice && (
              <div
                className={`rounded-xl border p-3 text-xs font-semibold ${
                  orderNotice.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                {orderNotice.text}
              </div>
            )}
          </form>
        </article>

        {/* Right: Creator Order Queue & Direct On-Site Delivery */}
        <article className="studio-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
            <div className="flex items-center gap-2.5">
              <ClipboardList className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  অর্ডার ও ডেলিভারি বোর্ড ({orders.length})
                </h2>
                <p className="text-xs text-slate-600">
                  কাস্টমারের অর্ডার থেকে ভিডিও বানিয়ে সরাসরি এখানেই ডেলিভারি দিন
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void loadOrders()}
              className="btn-studio-secondary min-h-[36px] px-3 text-xs"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>রিফ্রেশ</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {([
              { id: 'all' as const, label: 'সব' },
              { id: 'pending' as const, label: 'পেন্ডিং' },
              { id: 'in_progress' as const, label: 'কাজ চলছে' },
              { id: 'delivered' as const, label: 'ডেলিভার্ড' },
            ]).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setFilterStatus(st.id)}
                className={`rounded-lg border px-3 py-1 text-xs font-bold ${
                  filterStatus === st.id
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="mt-4 max-h-[540px] space-y-3 overflow-y-auto pr-1">
            {visibleOrders.map((order) => {
              const draft = deliveryDrafts[order.id] ?? {
                url: order.deliveryVideoUrl || '',
                note: order.deliveryNote || '',
              };
              const isDelivered = order.status === 'delivered';
              return (
                <div
                  key={order.id}
                  className="studio-subpanel space-y-3 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-xs font-bold text-slate-500">
                          {order.id}
                        </span>
                        <span className="text-sm font-extrabold text-slate-900">
                          {order.shopName || order.customerName}
                        </span>
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          ৳{order.amountBdt} · Trx: {order.bKashTrxId || 'N/A'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {order.customerName} {order.phone ? `· ${order.phone}` : ''} · {order.category}
                      </p>
                    </div>

                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        isDelivered
                          ? 'bg-emerald-600 text-white'
                          : order.status === 'in_progress'
                            ? 'bg-sky-100 text-sky-900'
                            : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {isDelivered
                        ? '✅ ডেলিভার্ড'
                        : order.status === 'in_progress'
                          ? '🎬 কাজ চলছে'
                          : '⏳ নতুন অর্ডার'}
                    </span>
                  </div>

                  <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800">
                    {order.brief}
                  </p>

                  {isDelivered && order.deliveryVideoUrl && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                        ডেলিভারি রেডি: {order.deliveryNote || 'ভিডিও ডাউনলোড করুন'}
                      </span>
                      <a
                        href={order.deliveryVideoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold underline"
                      >
                        <span>ভিডিও খুলুন</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto]">
                    <input
                      type="text"
                      value={draft.url}
                      onChange={(e) =>
                        setDeliveryDrafts((prev) => ({
                          ...prev,
                          [order.id]: { ...draft, url: e.target.value },
                        }))
                      }
                      placeholder="ডেলিভারি ভিডিওর লিংক / ফাইল নাম দিন..."
                      className="studio-input min-h-[38px] bg-white px-3 text-xs"
                    />
                    {onLoadOrderIntoMaker && (
                      <button
                        type="button"
                        onClick={() =>
                          onLoadOrderIntoMaker({
                            text: order.brief,
                            title: order.shopName || order.customerName,
                          })
                        }
                        className="btn-studio-secondary min-h-[38px] px-3 text-xs"
                      >
                        <Film className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span>ভিডিও মেকারে নিন</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => void handleUpdateDelivery(order.id, 'delivered')}
                      className="btn-studio-primary min-h-[38px] px-3 text-xs"
                    >
                      <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>ডেলিভারি দিন</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {visibleOrders.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                এই ক্যাটাগরিতে এখনো কোনো অর্ডার নেই।
              </div>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
