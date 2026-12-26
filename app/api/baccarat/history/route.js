import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getSessionUser } from '@/lib/auth';
import BaccaratRound from '@/models/BaccaratRound';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ success: false, rounds: [] }, { status: 401 });
    }

    await connectDB();
    const rounds = await BaccaratRound.find({ playerUsername: session.username })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    return NextResponse.json({
      success: true,
      rounds: rounds.map((r) => ({ ...r, id: r._id.toString() })),
    });
  } catch (error) {
    console.error('BACCARAT_HISTORY_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải lịch sử Baccarat.' },
      { status: 500 }
    );
  }
}
