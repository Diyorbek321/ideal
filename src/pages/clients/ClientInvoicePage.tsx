import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { clientsApi, settingsApi } from '@/api';
import type { ClientStatement, StatementWork } from '@/types';
import { STATUS_LABELS } from '@/lib/labels';
import { usePdfExport } from '@/components/reports/ReportToolbar';
import { formatCurrency, formatDate, formatDateTime, formatNumber, formatPhone } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { ErrorState, Loading } from '@/components/ui/States';

interface Filters {
  from: string;
  to: string;
  onlyUnpaid: boolean;
}

const statusText = (w: StatementWork) =>
  w.status === 'ESKI_QARZ' ? 'Eski qarz' : STATUS_LABELS[w.status];

/** Sana (YYYY-MM-DD) va "faqat qarzdor" bo'yicha buyurtmalarni tanlaydi */
function filterWorks(works: StatementWork[], f: Filters): StatementWork[] {
  return works.filter((w) => {
    const day = w.date.slice(0, 10);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (f.onlyUnpaid && w.amount - w.paid <= 0) return false;
    return true;
  });
}

/** "Angren shahar hokimligi" → "hisob-varaq-Angren-shahar-hokimligi-2026-12-01" */
const pdfFileName = (clientName: string) =>
  `hisob-varaq-${clientName.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}-${new Date().toISOString().slice(0, 10)}`;

// Mijozga beriladigan hisob varaq: bizdan olgan barcha buyurtmalar pozitsiyalari bilan (o'lcham, soni, narx), to'langan va qoldiq
export default function ClientInvoicePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [filters, setFilters] = useState<Filters>({ from: '', to: '', onlyUnpaid: false });
  const { data: st, isLoading, error, refetch } = useQuery({ queryKey: ['client-statement', id], queryFn: () => clientsApi.statement(id!), enabled: !!id });
  const { data: company } = useQuery({ queryKey: ['company'], queryFn: settingsApi.company });

  const pdf = usePdfExport(pdfFileName(st?.client.name ?? 'mijoz'));
  const works = useMemo(() => (st ? filterWorks(st.works, filters) : []), [st, filters]);
  if (isLoading) return <Loading rows={8} />;
  if (error || !st) return <ErrorState error={error} onRetry={refetch} />;

  const total = works.reduce((s, w) => s + w.amount, 0);
  const paid = works.reduce((s, w) => s + w.paid, 0);
  const isFiltered = Boolean(filters.from || filters.to || filters.onlyUnpaid);

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => navigate(-1)} aria-label="Orqaga"><ArrowLeft className="h-4 w-4" /></Button>
          <h1 className="text-2xl font-bold text-gray-900">Buyurtmalar hisob varag'i</h1>
        </div>
        <div className="flex gap-2">
          {works.length > 0 && pdf.button}
          <Button onClick={() => window.print()} disabled={!works.length}><Printer className="h-4 w-4" />Chop etish</Button>
        </div>
      </div>

      <FilterBar filters={filters} onChange={setFilters} />

      <div ref={pdf.ref} className="print-area mx-auto max-w-[900px] rounded-xl border border-gray-100 bg-white p-8 text-[12px] leading-relaxed text-black">
        <div className="mb-6 flex items-start justify-between gap-6">
          <div>
            <h2 className="text-lg font-bold">HISOB VARAQ</h2>
            <p className="text-gray-600">Sana: {formatDateTime(st.generatedAt)}</p>
            {(filters.from || filters.to) && (
              <p className="text-gray-600">Davr: {filters.from ? formatDate(filters.from) : '…'} — {filters.to ? formatDate(filters.to) : '…'}</p>
            )}
          </div>
          {company && (
            <div className="text-right text-xs text-gray-600">
              <p className="font-bold text-black">{company.name}</p>
              {company.phone && <p>{company.phone}</p>}
              {company.address && <p>{company.address}</p>}
            </div>
          )}
        </div>

        <ClientBlock client={st.client} />

        {works.length ? works.map((w, i) => <OrderBlock key={w.orderId} index={i + 1} work={w} />) : (
          <p className="my-8 text-center text-gray-500">{isFiltered ? 'Tanlangan shartlar bo\'yicha buyurtma yo\'q' : 'Buyurtmalar yo\'q'}</p>
        )}

        {works.length > 0 && <Summary count={works.length} total={total} paid={paid} />}

        <div className="mt-12 grid grid-cols-2 gap-8" data-pdf-block>
          <p>Bajaruvchi: ____________________</p>
          <p>Mijoz: ____________________</p>
        </div>
      </div>
    </div>
  );
}

function FilterBar({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const input = 'rounded-lg border border-gray-200 px-3 py-1.5 text-sm';
  return (
    <div className="no-print mx-auto flex max-w-[900px] flex-wrap items-end gap-3 rounded-xl border border-gray-100 bg-white p-4 text-sm">
      <label className="flex flex-col gap-1 text-gray-600">Dan
        <input type="date" className={input} value={filters.from} onChange={(e) => onChange({ ...filters, from: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-gray-600">Gacha
        <input type="date" className={input} value={filters.to} onChange={(e) => onChange({ ...filters, to: e.target.value })} />
      </label>
      <label className="flex items-center gap-2 py-1.5 text-gray-700">
        <input type="checkbox" checked={filters.onlyUnpaid} onChange={(e) => onChange({ ...filters, onlyUnpaid: e.target.checked })} />
        Faqat to'lanmaganlar
      </label>
      {(filters.from || filters.to || filters.onlyUnpaid) && (
        <Button variant="ghost" size="sm" onClick={() => onChange({ from: '', to: '', onlyUnpaid: false })}>Tozalash</Button>
      )}
      <span className="ml-auto self-center text-xs text-gray-500">Bo'sh qoldirilsa — barcha buyurtmalar</span>
    </div>
  );
}

function ClientBlock({ client }: { client: ClientStatement['client'] }) {
  const rows: Array<[string, string | null]> = [
    ['Mijoz', client.name],
    ['Mas\'ul shaxs', client.contactPerson],
    ['Telefon', client.phones.map(formatPhone).join(', ')],
    ['STIR', client.inn],
    ['Manzil', client.address],
  ];
  return (
    <dl data-pdf-block className="mb-6 grid grid-cols-[120px_1fr] gap-x-4 gap-y-0.5">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k} className="contents"><dt className="text-gray-600">{k}:</dt><dd className="font-medium">{v}</dd></div>
      ))}
    </dl>
  );
}

function OrderBlock({ index, work: w }: { index: number; work: StatementWork }) {
  const remaining = w.amount - w.paid;
  return (
    <section className="mb-5 break-inside-avoid" data-pdf-block>
      <div className="mb-1 flex items-baseline justify-between border-b-2 border-black pb-1">
        <h3 className="font-bold">{index}. Buyurtma №{w.number} <span className="font-normal text-gray-600">· {formatDate(w.date)}</span></h3>
        <span className="text-xs text-gray-600">{statusText(w)}</span>
      </div>

      {w.cancelled ? (
        <p className="py-1 text-gray-600">Bekor qilingan — {w.amount > 0 ? 'ushlab qolingan zaklat hisobga olinadi' : 'zaklat qaytarilgan'}</p>
      ) : w.items.length ? (
        <ItemsTable work={w} />
      ) : (
        <p className="py-1">{w.description}</p>
      )}

      <div className="mt-1 ml-auto w-72 space-y-0.5">
        <Line label="Jami" value={formatCurrency(w.amount)} bold />
        <Line label="To'langan" value={formatCurrency(w.paid)} />
        <Line label="Qoldiq" value={formatCurrency(remaining)} bold={remaining > 0} />
      </div>
    </section>
  );
}

function ItemsTable({ work: w }: { work: StatementWork }) {
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-b border-gray-400 text-left">
          <Th>Mahsulot</Th><Th right>O'lcham, sm</Th><Th right>m²</Th><Th right>Soni</Th><Th right>Narx</Th><Th right>Summa</Th>
        </tr>
      </thead>
      <tbody>
        {w.items.map((it, i) => (
          <tr key={i} className="border-b border-gray-200" data-pdf-block>
            <Td>
              {it.productType}
              {(it.material || it.finishing.length > 0) && (
                <span className="block text-[11px] text-gray-500">{[it.material, ...it.finishing].filter(Boolean).join(', ')}</span>
              )}
            </Td>
            <Td right>{formatNumber(it.widthCm)}×{formatNumber(it.heightCm)}</Td>
            <Td right>{formatNumber(it.areaM2 * it.quantity, 2)}</Td>
            <Td right>{it.quantity}</Td>
            <Td right>{formatCurrency(it.unitPrice)}</Td>
            <Td right>{formatCurrency(it.total)}</Td>
          </tr>
        ))}
        {w.installationPrice > 0 && (
          <tr className="border-b border-gray-200"><Td colSpan={5}>O'rnatish (montaj)</Td><Td right>{formatCurrency(w.installationPrice)}</Td></tr>
        )}
        {w.discount > 0 && (
          <tr className="border-b border-gray-200"><Td colSpan={5}>Chegirma</Td><Td right>− {formatCurrency(w.discount)}</Td></tr>
        )}
      </tbody>
    </table>
  );
}

function Summary({ count, total, paid }: { count: number; total: number; paid: number }) {
  const remaining = total - paid;
  const label = remaining > 0 ? 'Mijozning qarzi' : remaining < 0 ? 'Ortiqcha to\'langan' : 'Hisob-kitob yopilgan';
  return (
    <section className="mt-8 break-inside-avoid" data-pdf-block>
      <h3 className="mb-2 font-bold uppercase tracking-wide">Yakun</h3>
      <div className="space-y-1">
        <Line label="Buyurtmalar soni" value={String(count)} />
        <Line label="Jami buyurtmalar summasi" value={formatCurrency(total)} />
        <Line label="Jami to'langan" value={formatCurrency(paid)} />
      </div>
      <div className="mt-3 flex items-center justify-between rounded-lg border-2 border-black p-4 text-base">
        <span>{label}</span>
        <span className="text-xl font-black">{formatCurrency(Math.abs(remaining))}</span>
      </div>
    </section>
  );
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${bold ? 'font-bold' : ''}`}>
      <span>{label}</span><span className="whitespace-nowrap">{value}</span>
    </div>
  );
}

function Th({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return <th className={`py-1 pr-2 font-semibold ${right ? 'text-right' : ''}`}>{children}</th>;
}

function Td({ children, right, colSpan }: { children: React.ReactNode; right?: boolean; colSpan?: number }) {
  return <td colSpan={colSpan} className={`py-1 pr-2 align-top ${right ? 'whitespace-nowrap text-right' : ''}`}>{children}</td>;
}
