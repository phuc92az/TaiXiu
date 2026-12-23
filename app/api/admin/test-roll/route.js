import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import GameRound from '@/models/GameRound';
import AdminLog from '@/models/AdminLog';
import { requireAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => ({}));
    const rawDice = Array.isArray(body.dice) ? body.dice.map(Number) : [1, 4, 6];

    if (
      rawDice.length !== 3 ||
      !rawDice.every((n) => Number.isInteger(n) && n >= 1 && n <= 6)
    ) {
      return NextResponse.json(
        { success: false, message: 'Bộ xúc xắc kiểm thử phải gồm 3 số nguyên từ 1 đến 6.' },
        { status: 400 }
      );
    }

    const total = rawDice.reduce((s, n) => s + n, 0);
    const result = total >= 11 ? 'TAI' : 'XIU';

    await connectDB();
    const round = await GameRound.create({
      dice: rawDice,
      total,
      result,
      mode: 'TEST',
      playerUsername: 'ADMIN_TEST',
    });

    await AdminLog.create({
      action: 'RUN_TEST_ROLL',
      target: round._id.toString(),
      adminName: auth.user.username,
      details: `Chạy kiểm thử xúc xắc [${rawDice.join(', ')}] -> Tổng ${total} (${result})`,
    });

    return NextResponse.json({
      success: true,
      round: { ...round.toObject(), id: round._id.toString() },
    });
  } catch (error) {
    console.error('ADMIN_TEST_ROLL_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể chạy phiên kiểm thử.' },
      { status: 500 }
    );
  }
}
