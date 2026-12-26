import { NextResponse } from 'next/server';
import { randomInt } from 'node:crypto';
import { connectDB } from '@/lib/mongodb';
import { getSessionUser } from '@/lib/auth';
import Player from '@/models/Player';
import BaccaratRound from '@/models/BaccaratRound';
import GameConfig from '@/models/GameConfig';

export const runtime = 'nodejs';

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = [
  { rank: 'A', points: 1 },
  { rank: '2', points: 2 },
  { rank: '3', points: 3 },
  { rank: '4', points: 4 },
  { rank: '5', points: 5 },
  { rank: '6', points: 6 },
  { rank: '7', points: 7 },
  { rank: '8', points: 8 },
  { rank: '9', points: 9 },
  { rank: '10', points: 0 },
  { rank: 'J', points: 0 },
  { rank: 'Q', points: 0 },
  { rank: 'K', points: 0 },
];

function drawShoeCards() {
  const deck = [];
  for (const suit of SUITS) {
    for (const r of RANKS) {
      deck.push({ rank: r.rank, suit, points: r.points });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function handScore(cards) {
  return cards.reduce((sum, c) => sum + c.points, 0) % 10;
}

function playBaccaratHand() {
  const deck = drawShoeCards();
  const playerCards = [deck[0], deck[2]];
  const bankerCards = [deck[1], deck[3]];
  let nextIdx = 4;

  let pScore = handScore(playerCards);
  let bScore = handScore(bankerCards);

  // Natural 8 or 9 stops immediately
  if (pScore < 8 && bScore < 8) {
    let playerThird = null;
    if (pScore <= 5) {
      playerThird = deck[nextIdx++];
      playerCards.push(playerThird);
      pScore = handScore(playerCards);
    }

    if (!playerThird) {
      if (bScore <= 5) {
        bankerCards.push(deck[nextIdx++]);
        bScore = handScore(bankerCards);
      }
    } else {
      const p3 = playerThird.points;
      const shouldBankerDraw =
        bScore <= 2 ||
        (bScore === 3 && p3 !== 8) ||
        (bScore === 4 && p3 >= 2 && p3 <= 7) ||
        (bScore === 5 && p3 >= 4 && p3 <= 7) ||
        (bScore === 6 && (p3 === 6 || p3 === 7));

      if (shouldBankerDraw) {
        bankerCards.push(deck[nextIdx++]);
        bScore = handScore(bankerCards);
      }
    }
  }

  const result = pScore > bScore ? 'PLAYER' : bScore > pScore ? 'BANKER' : 'TIE';
  return { playerCards, bankerCards, playerScore: pScore, bankerScore: bScore, result };
}

function playForcedBaccaratHand(targetResult) {
  for (let i = 0; i < 500; i++) {
    const candidate = playBaccaratHand();
    if (candidate.result === targetResult) return candidate;
  }
  if (targetResult === 'TIE') {
    return {
      playerCards: [
        { rank: '9', suit: '♠', points: 9 },
        { rank: '10', suit: '♥', points: 0 },
      ],
      bankerCards: [
        { rank: '9', suit: '♦', points: 9 },
        { rank: 'K', suit: '♣', points: 0 },
      ],
      playerScore: 9,
      bankerScore: 9,
      result: 'TIE',
    };
  }
  return playBaccaratHand();
}

export async function POST(request) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng đăng nhập để chơi Baccarat.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const betSide = ['PLAYER', 'BANKER', 'TIE'].includes(body.betSide) ? body.betSide : null;
    const betAmount = Number(body.betAmount) > 0 ? Math.floor(Number(body.betAmount)) : 0;

    if (betAmount > 0 && (!betSide || betAmount < 100)) {
      return NextResponse.json(
        { success: false, message: 'Mức cược tối thiểu là 100 điểm.' },
        { status: 400 }
      );
    }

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

    let hand;
    let roundMode = 'RANDOM';
    let interventionUsed = false;

    if (config.baccaratOutcomeType === 'FORCE_PLAYER') {
      hand = playForcedBaccaratHand('PLAYER');
      roundMode = 'INTERVENED';
      interventionUsed = true;
    } else if (config.baccaratOutcomeType === 'FORCE_BANKER') {
      hand = playForcedBaccaratHand('BANKER');
      roundMode = 'INTERVENED';
      interventionUsed = true;
    } else if (config.baccaratOutcomeType === 'FORCE_TIE') {
      hand = playForcedBaccaratHand('TIE');
      roundMode = 'INTERVENED';
      interventionUsed = true;
    } else {
      hand = playBaccaratHand();
    }

    if (interventionUsed && config.baccaratApplyOnce) {
      config.baccaratOutcomeType = 'RANDOM';
      await config.save();
    }

    let payout = 0;
    if (betAmount > 0 && betSide) {
      if (hand.result === betSide) {
        if (betSide === 'PLAYER') payout = betAmount * 2;
        else if (betSide === 'BANKER') payout = betAmount + Math.floor(betAmount * 0.95);
        else if (betSide === 'TIE') payout = betAmount * 9;
      } else if (hand.result === 'TIE' && (betSide === 'PLAYER' || betSide === 'BANKER')) {
        // Tie refunds Player/Banker bets
        payout = betAmount;
      }

      player.balance = player.balance - betAmount + payout;
      player.totalBets += betAmount;
      if (payout > betAmount) {
        player.totalWins += payout - betAmount;
      }
      await player.save();
    }

    const round = await BaccaratRound.create({
      ...hand,
      mode: roundMode,
      playerUsername: player.username,
      betSide,
      betAmount,
      payout,
    });

    return NextResponse.json({
      success: true,
      round: { ...round.toObject(), id: round._id.toString() },
      balance: player.balance,
    });
  } catch (error) {
    console.error('BACCARAT_DEAL_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể chia bài Baccarat lúc này.' },
      { status: 500 }
    );
  }
}
