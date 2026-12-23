import { NextResponse } from 'next/server';
import { getSessionUser, ensureDefaultAccounts } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  try {
    await ensureDefaultAccounts();
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ success: false, user: null }, { status: 401 });
    }
    return NextResponse.json({ success: true, user });
  } catch (error) {
    console.error('AUTH_ME_ERROR', error);
    return NextResponse.json({ success: false, user: null }, { status: 500 });
  }
}
