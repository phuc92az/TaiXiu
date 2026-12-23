import { NextResponse } from 'next/server';
import { randomInt } from 'node:crypto';
import { connectDB } from '@/lib/mongodb';
import GameRound from '@/models/GameRound';
import GameConfig from '@/models/GameConfig';
import Player from '@/models/Player';
import { getSessionUser } from '@/lib/auth';

export const runtime = 'nodejs';

function isValidDice(arr) {
  return (
    Array.isArray(arr) &&
    arr.length === 3 &&
    arr.every((n) => Number.isInteger(n) && n >= 1 && n <= 6)
  );
}

function rollRandomDice() {
  return Array.from({ length: 3 }, () => randomInt(1, 7));
}

function rollConstrainedDice(targetResult) {
  // Rejection sampling: 3 dice sums are uniform over outcomes; TAI (11-18) and XIU (3-10) each occur ~50%
  for (let i = 0; i < 200; i++) {
    const candidate = rollRandomDice();
    const sum = candidate[0] + candidate[1] + candidate[2];
    if (targetResult === 'TAI' && sum >= 11) return candidate;
    if (targetResult === 'XIU' && sum <= 10) return candidate;
  }
  return targetResult === 'TAI' ? [4, 4, 4] : [1, 2, 3];
}

export async function POST(request) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng đăng nhập để tham gia chơi.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const betSide = body.betSide === 'TAI' || body.betSide === 'XIU' ? body.betSide : null;
    const betAmount = Number(body.betAmount) > 0 ? Math.floor(Number(body.betAmount)) : 0;

    await connectDB();

    const player = await Player.findById(session.id);
    if (!player) {
      return NextResponse.json(
        { success: false, message: 'Không tìm thấy tài khoản.' },
        { status: 404 }
      );
    }
    if (player.status === 'LOCKED') {
      return NextResponse.json(
        { success: false, message: 'Tài khoản của bạn đã bị Admin khóa.' },
        { status: 403 }
      );
    }
    if (betAmount > 0 && player.balance < betAmount) {
      return NextResponse.json(
        { success: false, message: 'Số điểm không đủ để đặt cược.' },
        { status: 400 }
      );
    }

    let config = await GameConfig.findOne({ key: 'GLOBAL' });
    if (!config) {
      config = await GameConfig.create({ key: 'GLOBAL' });
    }

    let dice;
    let roundMode = 'RANDOM';
    let interventionUsed = false;

    if (body.mode === 'TEST' && isValidDice(body.dice)) {
      dice = body.dice;
      roundMode = 'TEST';
    } else if (config.nextOutcomeType === 'FORCE_DICE' && isValidDice(config.forcedDice)) {
      dice = [...config.forcedDice];
      roundMode = 'INTERVENED';
      interventionUsed = true;
    } else if (config.nextOutcomeType === 'FORCE_TAI') {
      dice = rollConstrainedDice('TAI');
      roundMode = 'INTERVENED';
      interventionUsed = true;
    } else if (config.nextOutcomeType === 'FORCE_XIU') {
      dice = rollConstrainedDice('XIU');
      roundMode = 'INTERVENED';
      interventionUsed = true;
    } else if (config.testMode && isValidDice(config.testDice)) {
      dice = [...config.testDice];
      roundMode = 'TEST';
    } else {
      dice = rollRandomDice();
      roundMode = 'RANDOM';
    }

    if (interventionUsed && config.applyOnce) {
      config.nextOutcomeType = 'RANDOM';
      await config.save();
    }

    const total = dice.reduce((sum, n) => sum + n, 0);
    const result = total >= 11 ? 'TAI' : 'XIU';

    let payout = 0;
    if (player && betAmount > 0 && betSide) {
      const won = result === betSide;
      payout = won ? betAmount * 2 : 0;
      player.balance = player.balance - betAmount + payout;
      player.totalBets += betAmount;
      if (won) player.totalWins += betAmount;
      await player.save();
    }

    const round = await GameRound.create({
      dice,
      total,
      result,
      mode: roundMode,
      playerUsername: player ? player.username : null,
      betSide,
      betAmount,
      payout,
    });

    return NextResponse.json({
      success: true,
      round: {
        id: round._id.toString(),
        dice,
        total,
        result,
        mode: round.mode,
        playerUsername: round.playerUsername,
        betSide: round.betSide,
        betAmount: round.betAmount,
        payout: round.payout,
        createdAt: round.createdAt,
      },
      balance: player ? player.balance : null,
    });
  } catch (error) {
    console.error('ROLL_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tạo phiên. Kiểm tra cấu hình MongoDB.' },
      { status: 500 }
    );
  }
}
