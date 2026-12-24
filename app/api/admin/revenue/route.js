import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/auth';
import TopupTransaction from '@/models/TopupTransaction';
import GameRound from '@/models/GameRound';

export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const days = Math.min(30, Math.max(7, Number(searchParams.get('days')) || 14));

    await connectDB();

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - (days - 1));
    startDate.setHours(0, 0, 0, 0);

    const [
      topupTotalAgg,
      topupTodayAgg,
      roundTotalAgg,
      roundTodayAgg,
      dailyTopups,
      dailyRounds,
      recentTopups,
    ] = await Promise.all([
      TopupTransaction.aggregate([
        { $match: { status: 'CREDITED' } },
        { $group: { _id: null, totalAmount: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      TopupTransaction.aggregate([
        { $match: { status: 'CREDITED', createdAt: { $gte: startOfToday } } },
        { $group: { _id: null, totalAmount: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      GameRound.aggregate([
        { $match: { betAmount: { $gt: 0 } } },
        {
          $group: {
            _id: null,
            totalBet: { $sum: '$betAmount' },
            totalPayout: { $sum: '$payout' },
            count: { $sum: 1 },
          },
        },
      ]),
      GameRound.aggregate([
        { $match: { betAmount: { $gt: 0 }, createdAt: { $gte: startOfToday } } },
        {
          $group: {
            _id: null,
            totalBet: { $sum: '$betAmount' },
            totalPayout: { $sum: '$payout' },
            count: { $sum: 1 },
          },
        },
      ]),
      TopupTransaction.aggregate([
        { $match: { status: 'CREDITED', createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+07:00' },
            },
            topupAmount: { $sum: '$amount' },
            topupCount: { $sum: 1 },
          },
        },
      ]),
      GameRound.aggregate([
        { $match: { betAmount: { $gt: 0 }, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+07:00' },
            },
            betVolume: { $sum: '$betAmount' },
            payoutVolume: { $sum: '$payout' },
            betCount: { $sum: 1 },
          },
        },
      ]),
      TopupTransaction.find({ status: 'CREDITED' })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
    ]);

    const topupMap = new Map(dailyTopups.map((d) => [d._id, d]));
    const roundMap = new Map(dailyRounds.map((d) => [d._id, d]));

    const dailySeries = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d);

      const t = topupMap.get(key);
      const r = roundMap.get(key);
      const betVol = r?.betVolume || 0;
      const payVol = r?.payoutVolume || 0;

      dailySeries.push({
        date: key,
        topupAmount: t?.topupAmount || 0,
        topupCount: t?.topupCount || 0,
        betVolume: betVol,
        payoutVolume: payVol,
        houseProfit: betVol - payVol,
        betCount: r?.betCount || 0,
      });
    }

    const totalBet = roundTotalAgg[0]?.totalBet || 0;
    const totalPayout = roundTotalAgg[0]?.totalPayout || 0;
    const todayBet = roundTodayAgg[0]?.totalBet || 0;
    const todayPayout = roundTodayAgg[0]?.totalPayout || 0;

    return NextResponse.json({
      success: true,
      summary: {
        totalTopupVND: topupTotalAgg[0]?.totalAmount || 0,
        totalTopupCount: topupTotalAgg[0]?.count || 0,
        todayTopupVND: topupTodayAgg[0]?.totalAmount || 0,
        todayTopupCount: topupTodayAgg[0]?.count || 0,
        totalBetVolume: totalBet,
        totalPayoutVolume: totalPayout,
        houseProfit: totalBet - totalPayout,
        todayBetVolume: todayBet,
        todayPayoutVolume: todayPayout,
        todayHouseProfit: todayBet - todayPayout,
      },
      dailySeries,
      recentTopups: recentTopups.map((t) => ({ ...t, id: t._id.toString() })),
    });
  } catch (error) {
    console.error('ADMIN_REVENUE_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải dữ liệu doanh thu.' },
      { status: 500 }
    );
  }
}
