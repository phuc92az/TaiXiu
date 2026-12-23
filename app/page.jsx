'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const money = (n) => new Intl.NumberFormat('vi-VN').format(n);

const PIP_POSITIONS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function Die({ value, shaking, revealed }) {
  const pips = PIP_POSITIONS[value] || PIP_POSITIONS[1];
  const isRed = value === 1 || value === 4;

  return (
    <div className={`die ${shaking ? 'is-shaking' : ''} ${revealed ? 'is-revealed' : ''}`}>
      <div className="die-face">
        {Array.from({ length: 9 }).map((_, idx) => {
          const active = pips.includes(idx);
          return (
            <span
              key={idx}
              className={`pip ${active ? 'active' : ''} ${active && isRed ? 'red' : ''} ${active && value === 1 ? 'big' : ''}`}
            />
          );
        })}
      </div>
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [accountStatus, setAccountStatus] = useState('ACTIVE');
  const [balance, setBalance] = useState(10000);
  const [bet, setBet] = useState(500);
  const [side, setSide] = useState('TAI');
  const [dice, setDice] = useState([1, 4, 6]);
  const [round, setRound] = useState(null);
  const [pendingRound, setPendingRound] = useState(null);
  const [pendingBalance, setPendingBalance] = useState(null);
  const [pendingBet, setPendingBet] = useState(0);
  const [pendingSide, setPendingSide] = useState('TAI');
  // phase: 'idle' | 'shaking' | 'ready' | 'revealed'
  const [phase, setPhase] = useState('idle');
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [message, setMessage] = useState('Chọn Tài hoặc Xỉu để bắt đầu');
  const timerRef = useRef(null);
  const dragStartRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.success && data.user) {
          if (data.user.role === 'ADMIN') {
            router.replace('/admin');
            return;
          }
          setCurrentUser(data.user);
          setBalance(data.user.balance);
          setAccountStatus(data.user.status);
          if (data.user.status === 'LOCKED') {
            setMessage('Tài khoản đang bị khóa bởi Admin.');
          }
        } else {
          setCurrentUser(null);
          setMessage('Vui lòng đăng nhập để bắt đầu chơi.');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setCurrentUser(null);
    setRound(null);
    setPhase('idle');
    setMessage('Đã đăng xuất. Vui lòng đăng nhập lại.');
    router.push('/login');
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const isLocked = phase === 'shaking' || phase === 'ready';

  async function play() {
    if (!currentUser) {
      router.push('/login');
      return;
    }
    if (isLocked || accountStatus === 'LOCKED' || bet < 100 || bet > balance) return;

    const currentBet = bet;
    const currentSide = side;

    setPhase('shaking');
    setPendingRound(null);
    setPendingBalance(null);
    setPendingBet(currentBet);
    setPendingSide(currentSide);
    setMessage('Đang lắc xúc xắc...');
    setBalance((v) => v - currentBet);

    const minShake = new Promise((resolve) => {
      timerRef.current = setTimeout(resolve, 1250);
    });

    try {
      const [response] = await Promise.all([
        fetch('/api/game/roll', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'RANDOM',
            betSide: currentSide,
            betAmount: currentBet,
          }),
        }),
        minShake,
      ]);

      const rawText = await response.text();
      let data;
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(`Server trả về lỗi HTML (${response.status}). Hãy khởi động lại npm run dev.`);
      }
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Có lỗi xảy ra');
      }

      const r = data.round;
      setDice(r.dice);
      setPendingRound(r);
      setPendingBalance(typeof data.balance === 'number' ? data.balance : null);
      setDragOffset({ x: 0, y: 0 });
      setIsDragging(false);
      setPhase('ready');
      setMessage('Đã lắc xong! Giữ và kéo bát ra để xem kết quả.');
    } catch (e) {
      setBalance((v) => v + currentBet);
      setPhase('idle');
      setMessage(e.message);
    }
  }

  function openBowl() {
    if (phase !== 'ready' || !pendingRound) return;

    const r = pendingRound;
    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });
    dragStartRef.current = null;
    setRound(r);
    setPhase('revealed');

    if (typeof pendingBalance === 'number') {
      setBalance(pendingBalance);
    } else if (r.result === pendingSide) {
      setBalance((v) => v + pendingBet * 2);
    }

    if (r.result === pendingSide) {
      setMessage(`Chúc mừng! Bạn thắng ${money(pendingBet)} điểm.`);
    } else {
      setMessage(`Bạn chưa thắng. Kết quả là ${r.result === 'TAI' ? 'TÀI' : 'XỈU'}.`);
    }
    setPendingRound(null);
    setPendingBalance(null);
  }

  function handleBowlPointerDown(e) {
    if (phase !== 'ready') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX - dragOffset.x,
      startY: e.clientY - dragOffset.y,
    };
    setIsDragging(true);
  }

  function handleBowlPointerMove(e) {
    if (!isDragging || !dragStartRef.current || phase !== 'ready') return;
    if (e.pointerId !== dragStartRef.current.pointerId) return;

    const x = e.clientX - dragStartRef.current.startX;
    const y = e.clientY - dragStartRef.current.startY;
    setDragOffset({ x, y });
  }

  function handleBowlPointerUp(e) {
    if (!isDragging || !dragStartRef.current) return;
    if (e.pointerId !== dragStartRef.current.pointerId) return;

    const distance = Math.hypot(dragOffset.x, dragOffset.y);
    dragStartRef.current = null;
    setIsDragging(false);

    if (distance > 110) {
      openBowl();
    } else {
      setDragOffset({ x: 0, y: 0 });
    }
  }

  const bowlState =
    phase === 'shaking'
      ? 'covering'
      : phase === 'ready'
        ? 'ready'
        : 'lifted';

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">骰</span>
          <span>
            GOLDEN <b>LUCK</b>
            <small>TAI XIU CLUB · VIRTUAL PLAY</small>
          </span>
        </div>
        <div className="topbar-right">
          {currentUser ? (
            <>
              <div className="player-tag">
                <span>
                  {currentUser.role === 'ADMIN' ? 'QUẢN TRỊ VIÊN' : 'NGƯỜI CHƠI'}
                </span>
                <strong style={{ fontSize: 13, color: '#fff' }}>
                  {currentUser.username}
                </strong>
              </div>
              <div className="wallet">
                <span>ĐIỂM CỦA BẠN</span>
                <strong>◈ {money(balance)}</strong>
              </div>
              {currentUser.role === 'ADMIN' && (
                <Link href="/admin" className="admin-link">
                  ADMIN
                </Link>
              )}
              <button
                type="button"
                className="admin-link"
                onClick={handleLogout}
                style={{ cursor: 'pointer' }}
              >
                THOÁT
              </button>
            </>
          ) : (
            <Link href="/login" className="admin-link">
              ĐĂNG NHẬP
            </Link>
          )}
        </div>
      </header>

      <section className="hero">
        <div className="eyebrow">✦ TRÒ CHƠI GIẢI TRÍ ✦</div>
        <h1>
          TÀI <em>HAY</em> XỈU?
        </h1>
        <p>Thử vận may của bạn với ba viên xúc xắc.</p>
      </section>

      <section className="game-card">
        <div className="game-head">
          <span>PHIÊN CHƠI</span>
          <span className="live">
            <i /> ĐANG HOẠT ĐỘNG
          </span>
        </div>

        <div className="dice-stage">
          <div className={`plate-assembly ${phase === 'shaking' ? 'shaking' : ''}`}>
            <div className="dice-plate">
              <div className="dice-cluster">
                {dice.map((d, i) => (
                  <Die
                    key={i}
                    value={d}
                    shaking={phase === 'shaking'}
                    revealed={phase === 'revealed'}
                  />
                ))}
              </div>
            </div>

            <div
              role="slider"
              tabIndex={phase === 'ready' ? 0 : -1}
              aria-label="Kéo bát ra để xem kết quả"
              aria-valuetext={phase === 'ready' ? 'Đang úp bát' : 'Đã mở bát'}
              className={`bowl-lid ${bowlState} ${isDragging ? 'is-dragging' : ''}`}
              style={
                phase === 'ready' && (isDragging || dragOffset.x !== 0 || dragOffset.y !== 0)
                  ? {
                      transform: `translate(${dragOffset.x}px, ${dragOffset.y}px) rotate(${(dragOffset.x * 0.08).toFixed(2)}deg)`,
                    }
                  : undefined
              }
              onPointerDown={handleBowlPointerDown}
              onPointerMove={handleBowlPointerMove}
              onPointerUp={handleBowlPointerUp}
              onPointerCancel={handleBowlPointerUp}
            >
              <span className="bowl-knob" />
              <span className="bowl-crest">骰</span>
              {phase === 'ready' && !isDragging && (
                <span className="bowl-hint">GIỮ &amp; KÉO BÁT RA</span>
              )}
            </div>
          </div>
        </div>

        <div className="result-line">
          {phase === 'shaking' ? (
            <span>ĐANG LẮC XÚC XẮC TRONG BÁT...</span>
          ) : phase === 'ready' ? (
            <span>BÁT ĐÃ ÚP · <strong>GIỮ VÀ KÉO BÁT RA ĐỂ NẶN</strong></span>
          ) : round ? (
            <>
              <span>TỔNG ĐIỂM</span>
              <strong>
                {round.total} · {round.result === 'TAI' ? 'TÀI' : 'XỈU'}
              </strong>
            </>
          ) : (
            <span>{message}</span>
          )}
        </div>

        <div className="choice-label">CHỌN CỬA CỦA BẠN</div>
        <div className="choices">
          <button
            className={`choice tai ${side === 'TAI' ? 'selected' : ''}`}
            onClick={() => setSide('TAI')}
            disabled={isLocked}
          >
            TÀI<small>11 – 17 ĐIỂM</small>
          </button>
          <button
            className={`choice xiu ${side === 'XIU' ? 'selected' : ''}`}
            onClick={() => setSide('XIU')}
            disabled={isLocked}
          >
            XỈU<small>4 – 10 ĐIỂM</small>
          </button>
        </div>

        <div className="bet-row">
          <label htmlFor="bet">ĐIỂM ĐẶT</label>
          <div className="bet-control">
            <button onClick={() => setBet((v) => Math.max(100, v - 100))} disabled={isLocked}>
              −
            </button>
            <input
              id="bet"
              type="number"
              min="100"
              step="100"
              max={balance}
              value={bet}
              onChange={(e) => setBet(Math.max(100, Number(e.target.value) || 100))}
              disabled={isLocked}
            />
            <button onClick={() => setBet((v) => Math.min(balance, v + 100))} disabled={isLocked}>
              +
            </button>
          </div>
        </div>

        <div className="quick-bets">
          {[500, 1000, 2000, 5000].map((n) => (
            <button key={n} onClick={() => setBet(Math.min(n, balance))} disabled={isLocked}>
              {money(n)}
            </button>
          ))}
        </div>

        <button
          className="roll-button"
          onClick={play}
          disabled={
            authLoading ||
            (currentUser && (isLocked || accountStatus === 'LOCKED' || bet > balance || balance < 100))
          }
        >
          {authLoading
            ? 'ĐANG KIỂM TRA PHIÊN...'
            : !currentUser
              ? '✦  ĐĂNG NHẬP ĐỂ CHƠI'
              : accountStatus === 'LOCKED'
                ? 'TÀI KHOẢN ĐÃ BỊ KHÓA'
                : phase === 'shaking'
                  ? 'ĐANG LẮC XÚC XẮC...'
                  : phase === 'ready'
                    ? 'KÉO BÁT RA ĐỂ XEM KẾT QUẢ'
                    : '✦  LẮC XÚC XẮC'}
        </button>

        <p className="status">{message}</p>
      </section>

      <section className="history">
        <div>
          <span className="eyebrow">KẾT QUẢ MỚI NHẤT</span>
          <h2>Lịch sử phiên</h2>
        </div>
        {round ? (
          <div className="history-item">
            <b>#{round.id.slice(-6).toUpperCase()}</b>
            <span>{round.dice.join(' · ')}</span>
            <strong>
              {round.total} — {round.result}
            </strong>
          </div>
        ) : (
          <p>Chưa có phiên chơi nào.</p>
        )}
      </section>

      <footer>
        GOLDEN LUCK © 2026 <span>Chỉ sử dụng điểm ảo · Không có giá trị quy đổi thành tiền</span>
      </footer>
    </main>
  );
}
