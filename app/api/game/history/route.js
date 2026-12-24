import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import GameRound from '@/models/GameRound';
import { getSessionUser } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ success: false, rounds: [] }, { status: 401 });
    }

    await connectDB();
    const rounds = await GameRound.find({ playerUsername: session.username })
      .sort({ createdAt: -1 })
      .limit(14)
      .lean();

    return NextResponse.json({
      success: true,
      rounds: rounds.map((r) => ({ ...r, id: r._id.toString() })),
    });
  } catch (error) {
    console.error('GAME_HISTORY_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải lịch sử đặt cược.' },
      { status: 500 }
    );
  }
}
