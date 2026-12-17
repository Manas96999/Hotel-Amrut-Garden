import { NextResponse } from 'next/server';
import { readState, updateState } from '@/lib/appState';
import { isStaffAuthorized } from '@/lib/staffAuth';
import { isOwnerAuthorized, isPosAuthorized } from '@/lib/ownerAuth';
import { broadcastPing } from '@/lib/live';

export const dynamic = 'force-dynamic';

const PRINT_QUEUE_KEY = 'remote_print_queue';
const JOB_TTL_MS = 10 * 60 * 1000;
const STALE_CLAIM_MS = 60 * 1000;
const MAX_JOBS = 40;
const MAX_ATTEMPTS = 3;

export interface PrintQueueJob {
  id: string;
  kind: 'kot' | 'bill';
  orderId?: string;
  kotOrderId?: string;
  kotPayload?: any;
  invoiceHtml?: string;
  status: 'pending' | 'claimed' | 'done';
  createdAt: number;
  claimedAt?: number;
  attempts?: number;
}

interface PrintQueueState {
  jobs: PrintQueueJob[];
}

function pruneJobs(jobs: PrintQueueJob[] | undefined, now: number): PrintQueueJob[] {
  if (!Array.isArray(jobs)) return [];
  const active = jobs.filter((job) => {
    if (!job || !job.id) return false;
    if (now - Number(job.createdAt || 0) > JOB_TTL_MS) return false;
    if (job.status === 'done') return now - Number(job.createdAt || 0) <= 60 * 1000;
    return true;
  });
  return active.slice(-MAX_JOBS);
}

async function isAuthorized(req: Request): Promise<boolean> {
  return (
    (await isStaffAuthorized(req)) ||
    (await isOwnerAuthorized(req)) ||
    (await isPosAuthorized(req))
  );
}

export async function GET(req: Request) {
  try {
    if (!(await isAuthorized(req))) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const now = Date.now();
    const state = await readState<PrintQueueState>(PRINT_QUEUE_KEY);
    const jobs = pruneJobs(state?.value?.jobs, now).filter(
      (job) =>
        job.status === 'pending' ||
        (job.status === 'claimed' &&
          now - Number(job.claimedAt || job.createdAt) > STALE_CLAIM_MS &&
          Number(job.attempts || 0) < MAX_ATTEMPTS),
    );

    return NextResponse.json({ success: true, jobs }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'Failed to read print queue' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    if (!(await isAuthorized(req))) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || '').trim();
    const now = Date.now();

    if (action === 'enqueue') {
      const kind = body?.kind === 'bill' ? 'bill' : body?.kind === 'kot' ? 'kot' : null;
      if (!kind) {
        return NextResponse.json({ success: false, message: 'Invalid print job kind' }, { status: 400 });
      }
      if (kind === 'kot' && (!body?.kotPayload || typeof body.kotPayload !== 'object')) {
        return NextResponse.json({ success: false, message: 'Missing kotPayload' }, { status: 400 });
      }
      if (kind === 'bill' && typeof body?.invoiceHtml !== 'string') {
        return NextResponse.json({ success: false, message: 'Missing invoiceHtml' }, { status: 400 });
      }

      const jobId = `PR-${now}-${Math.random().toString(36).slice(2, 7)}`;
      const job: PrintQueueJob = {
        id: jobId,
        kind,
        ...(body?.orderId !== undefined && body?.orderId !== null ? { orderId: String(body.orderId) } : {}),
        ...(kind === 'kot'
          ? {
              kotOrderId: body?.kotOrderId ? String(body.kotOrderId) : `REMOTE-${jobId}`,
              kotPayload: body.kotPayload,
            }
          : {}),
        ...(kind === 'bill' ? { invoiceHtml: body.invoiceHtml } : {}),
        status: 'pending',
        createdAt: now,
        attempts: 0,
      };

      await updateState<PrintQueueState, void>(
        PRINT_QUEUE_KEY,
        () => ({ jobs: [] }),
        (state) => {
          const cleaned = pruneJobs(state.jobs, now);
          cleaned.push(job);
          state.jobs = cleaned.slice(-MAX_JOBS);
        },
      );

      try {
        await broadcastPing('orders', { event: 'print_queue', id: job.id });
      } catch {}

      return NextResponse.json({ success: true, job });
    }

    if (action === 'claim') {
      const id = String(body?.id || '').trim();
      if (!id) {
        return NextResponse.json({ success: false, message: 'Job id required' }, { status: 400 });
      }

      const claimedJob = await updateState<PrintQueueState, PrintQueueJob | null>(
        PRINT_QUEUE_KEY,
        () => ({ jobs: [] }),
        (state) => {
          state.jobs = pruneJobs(state.jobs, now);
          const target = state.jobs.find((j) => j.id === id);
          if (!target) return null;

          const canReclaimStale =
            target.status === 'claimed' &&
            now - Number(target.claimedAt || target.createdAt) > STALE_CLAIM_MS &&
            Number(target.attempts || 0) < MAX_ATTEMPTS;

          if (target.status !== 'pending' && !canReclaimStale) {
            return null;
          }

          target.status = 'claimed';
          target.claimedAt = now;
          target.attempts = Number(target.attempts || 0) + 1;
          return { ...target };
        },
      );

      return NextResponse.json({
        success: true,
        claimed: Boolean(claimedJob),
        job: claimedJob,
      });
    }

    if (action === 'done') {
      const id = String(body?.id || '').trim();
      if (!id) {
        return NextResponse.json({ success: false, message: 'Job id required' }, { status: 400 });
      }

      await updateState<PrintQueueState, void>(
        PRINT_QUEUE_KEY,
        () => ({ jobs: [] }),
        (state) => {
          state.jobs = pruneJobs(state.jobs, now);
          const target = state.jobs.find((j) => j.id === id);
          if (target) {
            target.status = 'done';
          }
        },
      );

      return NextResponse.json({ success: true });
    }

    if (action === 'fail') {
      const id = String(body?.id || '').trim();
      if (!id) {
        return NextResponse.json({ success: false, message: 'Job id required' }, { status: 400 });
      }

      await updateState<PrintQueueState, void>(
        PRINT_QUEUE_KEY,
        () => ({ jobs: [] }),
        (state) => {
          state.jobs = pruneJobs(state.jobs, now);
          const idx = state.jobs.findIndex((j) => j.id === id);
          if (idx < 0) return;
          const target = state.jobs[idx];
          if (Number(target.attempts || 0) >= MAX_ATTEMPTS) {
            target.status = 'done';
          } else if (target.status === 'claimed') {
            target.status = 'pending';
            delete target.claimedAt;
          }
        },
      );

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, message: 'Unknown action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'Print queue update failed' },
      { status: 500 },
    );
  }
}
