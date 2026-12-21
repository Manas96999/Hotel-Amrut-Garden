import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/serverSupabase';
import { isOwnerAuthorized } from '@/lib/ownerAuth';
import { updateState } from '@/lib/appState';
import { loadBilling } from '@/lib/billingServer';
import { businessDate, businessDayRange } from '@/lib/businessDay';
import { fetchAllRows } from '@/lib/paged';
import { EXPENSES_KEY, DailyExpenseEntry } from '@/lib/expensesServer';
import type { AuditEntry } from '@/lib/audit';

export const dynamic = 'force-dynamic';

const ACTIVE_ORDER_STATUSES = [
  'received',
  'pending',
  'preparing',
  'ready',
  'served',
  'billing',
  'awaiting_approval',
];

function isValidDateStr(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export async function POST(req: Request) {
  try {
    if (!(await isOwnerAuthorized(req))) {
      return NextResponse.json({ success: false, message: 'Owner authorization required' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const startDate = String(body.startDate || '').trim();
    const endDate = String(body.endDate || '').trim();

    if (body.confirm !== 'DELETE_BY_DATE') {
      return NextResponse.json({ success: false, message: 'Confirmation must be "DELETE_BY_DATE"' }, { status: 400 });
    }
    if (!isValidDateStr(startDate) || !isValidDateStr(endDate) || startDate > endDate) {
      return NextResponse.json({ success: false, message: 'Valid Start Date and End Date are required (Start <= End).' }, { status: 400 });
    }

    const { dayStartHour } = await loadBilling();
    const startObj = businessDayRange(startDate, dayStartHour).start;
    const endObj = businessDayRange(endDate, dayStartHour).end;
    const startMs = startObj.getTime();
    const endMs = endObj.getTime();

    const sb = getSupabaseAdmin();

    // 1. Delete non-active transactional orders inside business-day range (never reset invoice_counter)
    const matchingOrders = await fetchAllRows(() =>
      sb
        .from('orders')
        .select('id, status')
        .gte('created_at', startObj.toISOString())
        .lte('created_at', endObj.toISOString())
        .order('id', { ascending: true }),
    );
    const nonActiveOrderIds = matchingOrders
      .filter((row: any) => !ACTIVE_ORDER_STATUSES.includes(String(row.status || '')) && row.status !== 'daily_collection')
      .map((row: any) => Number(row.id))
      .filter((id: number) => Number.isFinite(id));

    let deletedOrders = 0;
    for (let i = 0; i < nonActiveOrderIds.length; i += 200) {
      const batch = nonActiveOrderIds.slice(i, i + 200);
      const { error } = await sb.from('orders').delete().in('id', batch);
      if (error) throw error;
      deletedOrders += batch.length;
    }

    // 2. Delete matching Z-Reports (both orders daily_collection rows & app_state day_close_reports + drafts)
    const reportRows = await fetchAllRows(() =>
      sb
        .from('orders')
        .select('id, items')
        .eq('status', 'daily_collection')
        .order('id', { ascending: true }),
    );
    const reportRowIds: number[] = [];
    for (const row of reportRows) {
      try {
        const items = typeof row.items === 'string' ? JSON.parse(row.items) : row.items;
        const report = Array.isArray(items)
          ? items.find((item: any) => item?.id === 'DAY_CLOSE_REPORT')?.report
          : null;
        if (report?.date && report.date >= startDate && report.date <= endDate) {
          reportRowIds.push(Number(row.id));
        }
      } catch {}
    }

    let deletedReports = 0;
    for (let i = 0; i < reportRowIds.length; i += 200) {
      const batch = reportRowIds.slice(i, i + 200);
      const { error } = await sb.from('orders').delete().in('id', batch);
      if (error) throw error;
      deletedReports += batch.length;
    }

    try {
      await updateState<{ list: any[] }, void>('day_close_reports', () => ({ list: [] }), (state) => {
        if (!Array.isArray(state.list)) return;
        const before = state.list.length;
        state.list = state.list.filter((r: any) => !r?.date || r.date < startDate || r.date > endDate);
        deletedReports = Math.max(deletedReports, before - state.list.length);
      });
    } catch {}

    try {
      await updateState<{ drafts: Record<string, any> }, void>('day_close_drafts', () => ({ drafts: {} }), (state) => {
        if (!state.drafts || typeof state.drafts !== 'object') return;
        for (const d of Object.keys(state.drafts)) {
          if (d >= startDate && d <= endDate) delete state.drafts[d];
        }
      });
    } catch {}

    // 3. Delete matching daily_expenses
    let deletedExpenses = 0;
    try {
      deletedExpenses = await updateState<{ list: DailyExpenseEntry[] }, number>(
        EXPENSES_KEY,
        () => ({ list: [] }),
        (state) => {
          const list = Array.isArray(state.list) ? state.list : [];
          const next = list.filter((e) => !e?.date || e.date < startDate || e.date > endDate);
          const removed = list.length - next.length;
          state.list = next;
          return removed;
        },
      );
    } catch {}

    // 4. Clean existing audit_log entries in that range without writing any new audit entry
    let cleanedAuditEntries = 0;
    try {
      cleanedAuditEntries = await updateState<{ list: AuditEntry[] }, number>(
        'audit_log',
        () => ({ list: [] }),
        (state) => {
          const list = Array.isArray(state.list) ? state.list : [];
          const next = list.filter((entry) => {
            const ms = Date.parse(String(entry?.at || ''));
            if (!Number.isFinite(ms)) return true;
            if (ms >= startMs && ms <= endMs) return false;
            const entryBizDate = businessDate(new Date(ms), dayStartHour);
            return entryBizDate < startDate || entryBizDate > endDate;
          });
          const removed = list.length - next.length;
          state.list = next;
          return removed;
        },
      );
    } catch {}

    return NextResponse.json({
      success: true,
      deletedOrders,
      deletedReports,
      deletedExpenses,
      cleanedAuditEntries,
    });
  } catch (err: any) {
    console.error('delete-by-date failed:', err);
    return NextResponse.json({ success: false, message: err?.message || 'Delete by date failed' }, { status: 500 });
  }
}
