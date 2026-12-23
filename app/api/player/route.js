import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Player from '@/models/Player';

export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const username = (searchParams.get('username') || 'khach_01').trim();

    await connectDB();
    let player = await Player.findOne({ username });
    if (!player) {
      player = await Player.create({
        username,
        displayName: username === 'khach_01' ? 'Khách 01' : username,
        balance: 10000,
      });
    }

    return NextResponse.json({
      success: true,
      player: {
        id: player._id.toString(),
        username: player.username,
        displayName: player.displayName,
        balance: player.balance,
        status: player.status,
      },
    });
  } catch (error) {
    console.error('PLAYER_GET_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải thông tin người chơi.' },
      { status: 500 }
    );
  }
}
