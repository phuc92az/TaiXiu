'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const money = (n) => new Intl.NumberFormat('vi-VN').format(n || 0);

const PIP_POSITIONS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const CHIPS = [
  { value: 100, label: '100' },
  { value: 500, label: '500' },
  { value: 1000, label: '1K' },
  { value: 2000, label: '2K' },
  { value: 5000, label: '5K' },
  { value: 10000, label: '10K' },
  { value: 50000, label: '50K' },
];

function Die({ value, shaking, revealed, posClass }) {
  const pips = PIP_POSITIONS[value] || PIP_POSITIONS[1];

  return (
    <div
      className={`die ${posClass} ${shaking ? 'is-shaking' : ''} ${revealed ? 'is-revealed' : ''}`}
    >
      <div className="die-face">
        {Array.from({ length: 9 }).map((_, idx) => {
          const active = pips.includes(idx);
          return (
            <span
              key={idx}
              className={`pip ${active ? 'active' : ''} ${active && value === 1 ? 'big' : ''}`}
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
  const [dice, setDice] = useState([6, 5, 5]);
  const [round, setRound] = useState(null);
  const [historyList, setHistoryList] = useState([]);
  const [pendingRound, setPendingRound] = useState(null);
  const [pendingBalance, setPendingBalance] = useState(null);
  const [pendingBet, setPendingBet] = useState(0);
  const [pendingSide, setPendingSide] = useState('TAI');
  // phase: 'idle' | 'shaking' | 'ready' | 'revealed'
  const [phase, setPhase] = useState('idle');
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [message, setMessage] = useState('Chọn cửa TÀI hoặc XỈU, chọn mức cược rồi bấm ĐẶT CƯỢC');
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
  }, [router]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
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

  const isLocked = phase === 'shaking' || phase === 'ready';

  function addChip(amount) {
    if (isLocked) return;
    setBet((prev) => {
      const next = (prev || 0) + amount;
      return balance > 0 ? Math.min(balance, next) : next;
    });
  }

  function handleAllIn() {
    if (isLocked || balance < 100) return;
    setBet(balance);
    setMessage(`Đã chọn ALL-IN toàn bộ ${money(balance)} điểm!`);
  }

  function handleCancelBet() {
    if (isLocked) return;
    setBet(0);
    setMessage('Đã hủy mức cược. Hãy chọn chip hoặc bấm ALL-IN.');
  }

  async function play() {
    if (!currentUser) {
      router.push('/login');
      return;
    }
    if (isLocked || accountStatus === 'LOCKED') return;
    if (bet < 100) {
      setMessage('Mức cược tối thiểu là 100 điểm.');
      return;
    }
    if (bet > balance) {
      setMessage('Số điểm cược vượt quá số dư hiện có.');
      return;
    }

    const currentBet = bet;
    const currentSide = side;

    setPhase('shaking');
    setPendingRound(null);
    setPendingBalance(null);
    setPendingBet(currentBet);
    setPendingSide(currentSide);
    setMessage('Đang xóc đĩa... Chờ nắp đậy xong để nặn!');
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
        throw new Error(`Server trả về lỗi HTML (${response.status}).`);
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
      setMessage('Đã xóc xong! Giữ và kéo nắp che từ từ ra để nặn.');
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
    setHistoryList((prev) => [r, ...prev].slice(0, 14));
    setPhase('revealed');

    if (typeof pendingBalance === 'number') {
      setBalance(pendingBalance);
    } else if (r.result === pendingSide) {
      setBalance((v) => v + pendingBet * 2);
    }

    if (r.result === pendingSide) {
      setMessage(`Chúc mừng! Bạn thắng +${money(pendingBet)} điểm.`);
    } else {
      setMessage(`Chưa may mắn! Kết quả là ${r.result === 'TAI' ? 'TÀI' : 'XỈU'} (${r.total} điểm).`);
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
    phase === 'shaking' ? 'covering' : phase === 'ready' ? 'ready' : 'lifted';

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">骰</span>
          <span>
            GOLDEN <b>LUCK</b>
            <small>TAI XIU CASINO · VIRTUAL PLAY</small>
          </span>
        </div>

        <div className="topbar-right">
          {currentUser ? (
            <>
              <div className="player-tag">
                <span>NGƯỜI CHƠI</span>
                <strong style={{ fontSize: 13, color: '#fff' }}>{currentUser.username}</strong>
              </div>
              <div className="wallet">
                <span>SỐ DƯ ĐIỂM ẢO</span>
                <strong>◈ {money(balance)}</strong>
              </div>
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

      {/* Main Metallic Bronze-Gold Tai Xiu Board */}
      <section className="tx-board-wrap">
        <div className="tx-crest">
          <span className="tx-crest-dice">🎲</span>
          <span className="tx-crest-title">TÀI XỈU</span>
          <span className="tx-crest-coins">🪙</span>
        </div>

        <div className="tx-board">
          {/* Top Icon + Session Strip */}
          <div className="tx-board-top">
            <div className="tx-icon-group">
              <button
                type="button"
                className="tx-circle-btn"
                onClick={() => setShowRules((v) => !v)}
                title="Luật chơi"
              >
                ?
              </button>
              <button
                type="button"
                className="tx-circle-btn"
                onClick={() => setShowRules((v) => !v)}
                title="Thông tin"
              >
                i
              </button>
            </div>

            <div className="tx-session-pill">
              {round ? `#${round.id.slice(-6).toUpperCase()}` : '#811437'}
            </div>

            <div className="tx-icon-group">
              <span className="tx-status-badge">
                {phase === 'shaking'
                  ? 'ĐANG XÓC'
                  : phase === 'ready'
                    ? 'NẶN BÁT'
                    : round
                      ? `${round.total} · ${round.result}`
                      : 'SẴN SÀNG'}
              </span>
            </div>
          </div>

          {showRules && (
            <div className="tx-rules-box">
              <b>Luật chơi Tài Xỉu (Điểm ảo):</b> Tổng 3 viên xúc xắc từ <b>11 – 17 điểm</b> là{' '}
              <b>TÀI</b>; từ <b>4 – 10 điểm</b> là <b>XỈU</b>. Thắng nhận x2 tiền cược. Sau khi bấm{' '}
              <b>ĐẶT CƯỢC</b>, giữ và kéo nắp che ra để nặn kết quả.
            </div>
          )}

          {/* 3-Column Arena: TAI | CENTER PIT + LID | XIU */}
          <div className="tx-arena">
            {/* Left: TAI */}
            <div
              className={`tx-side-panel tai ${side === 'TAI' ? 'selected' : ''} ${
                phase === 'revealed' && round?.result === 'TAI' ? 'winner' : ''
              }`}
              onClick={() => !isLocked && setSide('TAI')}
            >
              <div className="tx-side-meta">11 – 17 ĐIỂM</div>
              <div className="tx-side-title tai-text">TÀI</div>
              <div className="tx-side-amount">
                {side === 'TAI' ? `◈ ${money(bet)}` : '◈ 0'}
              </div>
              <button
                type="button"
                className={`tx-side-btn ${side === 'TAI' ? 'active' : ''}`}
                disabled={isLocked}
                onClick={(e) => {
                  e.stopPropagation();
                  setSide('TAI');
                }}
              >
                {side === 'TAI' ? 'ĐANG CHỌN TÀI' : 'ĐẶT CƯỢC'}
              </button>
            </div>

            {/* Center: Circular Pit + 3 Red 3D Dice + Draggable Lid */}
            <div className="tx-pit-wrap">
              <div className={`plate-assembly ${phase === 'shaking' ? 'shaking' : ''}`}>
                <div className="tx-pit">
                  <div className="dice-triangle">
                    <Die
                      value={dice[0]}
                      posClass="die-top"
                      shaking={phase === 'shaking'}
                      revealed={phase === 'revealed'}
                    />
                    <Die
                      value={dice[1]}
                      posClass="die-bl"
                      shaking={phase === 'shaking'}
                      revealed={phase === 'revealed'}
                    />
                    <Die
                      value={dice[2]}
                      posClass="die-br"
                      shaking={phase === 'shaking'}
                      revealed={phase === 'revealed'}
                    />
                  </div>
                </div>

                {/* Draggable Lid (Nắp che để nặn) */}
                <div
                  role="slider"
                  tabIndex={phase === 'ready' ? 0 : -1}
                  aria-label="Kéo nắp che ra để nặn xúc xắc"
                  aria-valuetext={phase === 'ready' ? 'Đang đậy nắp' : 'Đã mở nắp'}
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
                    <span className="bowl-hint">KÉO NẮP ĐỂ NẶN</span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: XIU */}
            <div
              className={`tx-side-panel xiu ${side === 'XIU' ? 'selected' : ''} ${
                phase === 'revealed' && round?.result === 'XIU' ? 'winner' : ''
              }`}
              onClick={() => !isLocked && setSide('XIU')}
            >
              <div className="tx-side-meta">4 – 10 ĐIỂM</div>
              <div className="tx-side-title xiu-text">XỈU</div>
              <div className="tx-side-amount">
                {side === 'XIU' ? `◈ ${money(bet)}` : '◈ 0'}
              </div>
              <button
                type="button"
                className={`tx-side-btn ${side === 'XIU' ? 'active' : ''}`}
                disabled={isLocked}
                onClick={(e) => {
                  e.stopPropagation();
                  setSide('XIU');
                }}
              >
                {side === 'XIU' ? 'ĐANG CHỌN XỈU' : 'ĐẶT CƯỢC'}
              </button>
            </div>
          </div>

          {/* 14-Slot Bead Road Bar */}
          <div className="tx-road-bar" title="Lịch sử cầu Tài / Xỉu">
            {Array.from({ length: 14 }).map((_, idx) => {
              const item = historyList[13 - idx];
              return (
                <span
                  key={idx}
                  className={`road-dot ${
                    item ? (item.result === 'TAI' ? 'tai' : 'xiu') : 'empty'
                  }`}
                  title={
                    item
                      ? `${item.dice.join('-')} = ${item.total} (${item.result})`
                      : 'Chưa có dữ liệu'
                  }
                />
              );
            })}
          </div>
        </div>

        {/* Chip Denominations Row */}
        <div className="tx-chip-strip">
          {CHIPS.map((c) => (
            <button
              key={c.value}
              type="button"
              className="tx-rect-chip"
              onClick={() => addChip(c.value)}
              disabled={isLocked}
              title={`Cộng thêm ${money(c.value)} điểm`}
            >
              +{c.label}
            </button>
          ))}
        </div>

        {/* 3 Glossy Pill Action Buttons: ALL-IN | ĐẶT CƯỢC | HỦY */}
        <div className="tx-action-pills">
          <button
            type="button"
            className="pill-btn pill-allin"
            onClick={handleAllIn}
            disabled={isLocked || !currentUser || balance < 100}
          >
            ALL-IN
          </button>

          <button
            type="button"
            className="pill-btn pill-bet"
            onClick={play}
            disabled={
              authLoading ||
              (currentUser && (isLocked || accountStatus === 'LOCKED' || balance < 100))
            }
          >
            {authLoading
              ? 'ĐANG TẢI...'
              : !currentUser
                ? 'ĐĂNG NHẬP'
                : accountStatus === 'LOCKED'
                  ? 'ĐÃ KHÓA'
                  : phase === 'shaking'
                    ? 'ĐANG XÓC...'
                    : phase === 'ready'
                      ? 'KÉO NẮP NẶN'
                      : 'ĐẶT CƯỢC'}
          </button>

          <button
            type="button"
            className="pill-btn pill-cancel"
            onClick={handleCancelBet}
            disabled={isLocked || bet === 0}
          >
            HỦY
          </button>
        </div>

        <p className="status">{message}</p>
      </section>

      <section className="history">
        <div>
          <span className="eyebrow">KẾT QUẢ MỚI NHẤT</span>
          <h2>Lịch sử phiên vừa chơi</h2>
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
        GOLDEN LUCK © 2026{' '}
        <span>Chỉ sử dụng điểm ảo · Không có giá trị quy đổi thành tiền</span>
      </footer>
    </main>
  );
}
