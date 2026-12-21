import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  isOwnerAuthorized,
  fetchDynamicStationCredentials,
  saveDynamicStationCredentials,
} from '@/lib/ownerAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!(await isOwnerAuthorized(req))) {
    return NextResponse.json({ success: false, error: 'Owner authorization required' }, { status: 403 });
  }
  try {
    const creds = await fetchDynamicStationCredentials(true);
    return NextResponse.json({
      success: true,
      posEmail: creds?.posEmail || '',
      hasPosPassword: Boolean(creds?.posPassword),
      hasCaptainPassword: Boolean(creds?.captainPassword),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ success: false, error: 'Failed to load station credentials' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await isOwnerAuthorized(req))) {
    return NextResponse.json({ success: false, error: 'Owner authorization required' }, { status: 403 });
  }
  try {
    const body = await req.json();
    const posEmail = typeof body.posEmail === 'string' ? body.posEmail.trim() : undefined;
    const posPassword = typeof body.posPassword === 'string' ? body.posPassword.trim() : '';
    const captainPassword = typeof body.captainPassword === 'string' ? body.captainPassword.trim() : '';

    if (posPassword && posPassword.length < 4) {
      return NextResponse.json({ success: false, error: 'POS password / PIN must be at least 4 characters.' }, { status: 400 });
    }
    if (captainPassword && captainPassword.length < 4) {
      return NextResponse.json({ success: false, error: 'Captain password / PIN must be at least 4 characters.' }, { status: 400 });
    }
    if (posEmail === undefined && !posPassword && !captainPassword) {
      return NextResponse.json({ success: false, error: 'Enter POS or Captain credentials to update.' }, { status: 400 });
    }

    const updated = await saveDynamicStationCredentials({
      ...(posEmail !== undefined ? { posEmail } : {}),
      ...(posPassword ? { posPassword } : {}),
      ...(captainPassword ? { captainPassword } : {}),
    });

    return NextResponse.json({
      success: true,
      posEmail: updated.posEmail || '',
      hasPosPassword: Boolean(updated.posPassword),
      hasCaptainPassword: Boolean(updated.captainPassword),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to update station credentials' }, { status: 500 });
  }
}
