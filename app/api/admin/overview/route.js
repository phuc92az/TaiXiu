import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Player from '@/models/Player';
import GameRound from '@/models/GameRound';
import GameConfig from '@/models/GameConfig';
import AdminLog from '@/models/AdminLog';
import TopupTransaction from '@/models/TopupTransaction';
import { requireAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    await connectDB();

    const [
      totalPlayers,
      lockedPlayers,
      balanceAgg,
      totalRounds,
      taiRounds,
      xiuRounds,
      intervenedRounds,
      testRounds,
      volumeAgg,
      recentRounds,
      recentLogs,
      configDoc,
      topupAgg,
    ] = await Promise.all([
      Player.countDocuments(),
      Player.countDocuments({ status: 'LOCKED' }),
      Player.aggregate([{ $group: { _id: null, total: { $sum: '$balance' } } }]),
      GameRound.countDocuments(),
      GameRound.countDocuments({ result: 'TAI' }),
      GameRound.countDocuments({ result: 'XIU' }),
      GameRound.countDocuments({ mode: 'INTERVENED' }),
      GameRound.countDocuments({ mode: 'TEST' }),
      GameRound.aggregate([
        { $group: { _id: null, totalBet: { $sum: '$betAmount' }, totalPayout: { $sum: '$payout' } } },
      ]),
      GameRound.find().sort({ createdAt: -1 }).limit(8).lean(),
      AdminLog.find().sort({ createdAt: -1 }).limit(8).lean(),
      GameConfig.findOne({ key: 'GLOBAL' }).lean(),
      TopupTransaction.aggregate([
        { $match: { status: 'CREDITED' } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
    ]);

    return NextResponse.json({
      success: true,
      stats: {
        totalPlayers,
        activePlayers: totalPlayers - lockedPlayers,
        lockedPlayers,
        totalVirtualPoints: balanceAgg[0]?.total || 0,
        totalRounds,
        taiRounds,
        xiuRounds,
        intervenedRounds,
        testRounds,
        totalBetVolume: volumeAgg[0]?.totalBet || 0,
        totalPayoutVolume: volumeAgg[0]?.totalPayout || 0,
        totalTopupVND: topupAgg[0]?.total || 0,
        totalTopupCount: topupAgg[0]?.count || 0,
      },
      config: configDoc || {
        key: 'GLOBAL',
        nextOutcomeType: 'RANDOM',
        forcedDice: [6, 6, 5],
        applyOnce: true,
        testMode: false,
        testDice: [1, 4, 6],
      },
      recentRounds: recentRounds.map((r) => ({ ...r, id: r._id.toString() })),
      recentLogs: recentLogs.map((l) => ({ ...l, id: l._id.toString() })),
    });
  } catch (error) {
    console.error('ADMIN_OVERVIEW_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải dữ liệu thống kê.' },
      { status: 500 }
    );
  }
}
