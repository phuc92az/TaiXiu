'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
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
  { value: 100000, label: '100K' },
];

const BETTING_SECONDS = 30;
const PEEK_TIMEOUT_SECONDS = 5;
const REVEAL_PAUSE_SECONDS = 5;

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
  const [confirmedBet, setConfirmedBet] = useState(null); // { side, amount }
  const [dice, setDice] = useState([6, 5, 5]);
  const [round, setRound] = useState(null);
  const [historyList, setHistoryList] = useState([]);
  const [pendingRound, setPendingRound] = useState(null);
  const [pendingBalance, setPendingBalance] = useState(null);
  // phase: 'idle' | 'shaking' | 'betting' | 'resolving' | 'ready' | 'revealed'
  const [phase, setPhase] = useState('idle');
  const [countdown, setCountdown] = useState(BETTING_SECONDS);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [musicOn, setMusicOn] = useState(true);
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupAmount, setTopupAmount] = useState(10000);
  const [topupInput, setTopupInput] = useState('10000');
  const [topupInfo, setTopupInfo] = useState(null);
  const [activeTransferContent, setActiveTransferContent] = useState('');
  const [topupLoading, setTopupLoading] = useState(false);
  const [topupNotice, setTopupNotice] = useState('');
  const [message, setMessage] = useState('Đang chuẩn bị bàn chơi...');

  const dragStartRef = useRef(null);
  const confirmedBetRef = useRef(null);
  const audioRef = useRef(null);
  const balanceRef = useRef(balance);

  useEffect(() => {
    balanceRef.current = balance;
  }, [balance]);

  useEffect(() => {
    confirmedBetRef.current = confirmedBet;
  }, [confirmedBet]);

  const startNewRound = useCallback(() => {
    setConfirmedBet(null);
    confirmedBetRef.current = null;
    setPendingRound(null);
    setPendingBalance(null);
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
    setPhase('shaking');
    setMessage('Đang tự động xóc xúc xắc cho phiên mới...');
  }, []);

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
          fetch('/api/game/history')
            .then((r) => r.json())
            .then((hist) => {
              if (!cancelled && hist.success && Array.isArray(hist.rounds)) {
                setHistoryList(hist.rounds);
              }
            })
            .catch(() => {});
          if (data.user.status === 'LOCKED') {
            setMessage('Tài khoản đang bị khóa bởi Admin.');
          } else {
            startNewRound();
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
  }, [router, startNewRound]);

  // Background music: auto-start on first user interaction if browser blocks autoplay
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = 0.35;

    if (!musicOn) {
      audio.pause();
      return;
    }

    const tryPlay = () => {
      audio.play().catch(() => {});
    };

    tryPlay();
    window.addEventListener('pointerdown', tryPlay, { once: true });
    return () => window.removeEventListener('pointerdown', tryPlay);
  }, [musicOn]);

  function toggleMusic() {
    const audio = audioRef.current;
    setMusicOn((prev) => {
      const next = !prev;
      if (audio) {
        if (next) {
          audio.volume = 0.35;
          audio.play().catch(() => {});
        } else {
          audio.pause();
        }
      }
      return next;
    });
  }

  const fetchTopupInfo = useCallback(async (silent = false, forceNewCode = false) => {
    if (!silent) setTopupLoading(true);
    try {
      const res = await fetch('/api/payment/vietqr');
      const data = await res.json();
      if (data.success) {
        setTopupInfo(data);
        setActiveTransferContent((prev) =>
          forceNewCode || !prev ? data.transferContent : prev
        );
        if (typeof data.balance === 'number' && data.balance > balanceRef.current) {
          const gained = data.balance - balanceRef.current;
          setBalance(data.balance);
          setActiveTransferContent(data.transferContent);
          setTopupNotice(`Thanh toán thành công! Đã cộng +${money(gained)} điểm vào tài khoản.`);
          setMessage(`Nạp điểm thành công: +${money(gained)} điểm!`);
        } else if (typeof data.balance === 'number') {
          setBalance(data.balance);
        }
      }
    } catch {
      if (!silent) setTopupNotice('Không thể tải thông tin VietQR.');
    } finally {
      if (!silent) setTopupLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!topupOpen) {
      setActiveTransferContent('');
      return;
    }
    fetchTopupInfo(false, true);
    const interval = setInterval(() => {
      fetchTopupInfo(true, false);
    }, 4000);
    return () => clearInterval(interval);
  }, [topupOpen, fetchTopupInfo]);

  // Phase 1: Auto shake for 1.25s -> enter 30s betting countdown
  useEffect(() => {
    if (phase !== 'shaking') return;
    const t = setTimeout(() => {
      setCountdown(BETTING_SECONDS);
      setPhase('betting');
      setMessage('Đã xóc xong! Bạn có 30 giây để chọn cửa & đặt cược trước khi mở nặn.');
    }, 1250);
    return () => clearTimeout(t);
  }, [phase]);

  // Phase 2: 30s betting countdown -> roll result on server -> unlock lid for dragging
  useEffect(() => {
    if (phase !== 'betting') return;
    if (countdown <= 0) {
      setPhase('resolving');
      const activeBet = confirmedBetRef.current;

      fetch('/api/game/roll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'RANDOM',
          betSide: activeBet?.side || null,
          betAmount: activeBet?.amount || 0,
        }),
      })
        .then(async (res) => {
          const rawText = await res.text();
          let data;
          try {
            data = JSON.parse(rawText);
          } catch {
            throw new Error(`Server trả về lỗi HTML (${res.status}).`);
          }
          if (!res.ok || !data.success) {
            throw new Error(data.message || 'Không thể lấy kết quả phiên.');
          }
          return data;
        })
        .then((data) => {
          setDice(data.round.dice);
          setPendingRound(data.round);
          setPendingBalance(typeof data.balance === 'number' ? data.balance : null);
          setDragOffset({ x: 0, y: 0 });
          setIsDragging(false);
          setCountdown(PEEK_TIMEOUT_SECONDS);
          setPhase('ready');
          setMessage('Hết 30 giây! Giữ và kéo nắp che ra để nặn (tự mở sau 10s).');
        })
        .catch((err) => {
          if (activeBet?.amount) {
            setBalance((v) => v + activeBet.amount);
          }
          setConfirmedBet(null);
          setMessage(err.message);
          setPhase('betting');
          setCountdown(BETTING_SECONDS);
        });
      return;
    }

    const timer = setTimeout(() => {
      setCountdown((c) => c - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [phase, countdown]);

  // Phase 3: Auto-open lid after 10s if player doesn't drag it open
  useEffect(() => {
    if (phase !== 'ready' || isDragging) return;
    if (countdown <= 0) {
      openBowl();
      return;
    }
    const timer = setTimeout(() => {
      setCountdown((c) => c - 1);
    }, 1000);
    return () => clearTimeout(timer);
  });

  // Phase 4: After reveal, wait 5s then auto start next round
  useEffect(() => {
    if (phase !== 'revealed') return;
    if (countdown <= 0) {
      startNewRound();
      return;
    }
    const timer = setTimeout(() => {
      setCountdown((c) => c - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [phase, countdown, startNewRound]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setCurrentUser(null);
    setRound(null);
    setPhase('idle');
    setMessage('Đã đăng xuất. Vui lòng đăng nhập lại.');
    router.push('/login');
  }

  const isBettingOpen = phase === 'betting' && countdown > 5 && accountStatus !== 'LOCKED';
  const canEditSide = isBettingOpen && !confirmedBet;

  function addChip(amount) {
    if (!isBettingOpen) return;
    setBet((prev) => {
      const next = (prev || 0) + amount;
      return balance > 0 ? Math.min(balance, next) : next;
    });
  }

  function handleAllIn() {
    if (!isBettingOpen || balance < 100) return;
    setBet(balance);
    setMessage(`Đã chọn ALL-IN ${money(balance)} điểm. Bấm ĐẶT CƯỢC để chốt!`);
  }

  function handleCancelBet() {
    if (!isBettingOpen) return;
    if (bet > 0) {
      setBet(0);
      setMessage('Đã xóa mức cược đang chọn.');
    } else if (confirmedBet) {
      setBalance((v) => v + confirmedBet.amount);
      setConfirmedBet(null);
      setMessage('Đã hủy toàn bộ cược phiên này và hoàn lại điểm.');
    }
  }

  function handlePlaceBet() {
    if (!currentUser) {
      router.push('/login');
      return;
    }
    if (!isBettingOpen) return;
    const targetSide = confirmedBet ? confirmedBet.side : side;
    if (bet < 100) {
      setMessage('Mức cược tối thiểu mỗi lần là 100 điểm.');
      return;
    }
    if (bet > balance) {
      setMessage('Số điểm cược vượt quá số dư hiện có.');
      return;
    }
    setBalance((v) => v - bet);
    const nextTotal = (confirmedBet?.amount || 0) + bet;
    setConfirmedBet({ side: targetSide, amount: nextTotal });
    setBet(0);
    setMessage(
      `Đã đặt tổng ${money(nextTotal)} điểm vào cửa ${targetSide === 'TAI' ? 'TÀI' : 'XỈU'}. Có thể chọn chip để cược thêm trước khi còn 5s!`
    );
  }

  function openBowl() {
    if (phase !== 'ready' || !pendingRound) return;

    const r = pendingRound;
    const activeBet = confirmedBetRef.current;

    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });
    dragStartRef.current = null;
    setRound(r);
    setHistoryList((prev) => [r, ...prev].slice(0, 14));
    setCountdown(REVEAL_PAUSE_SECONDS);
    setPhase('revealed');

    if (typeof pendingBalance === 'number') {
      setBalance(pendingBalance);
    } else if (activeBet && r.result === activeBet.side) {
      setBalance((v) => v + activeBet.amount * 2);
    }

    if (!activeBet) {
      setMessage(`Kết quả phiên: ${r.result === 'TAI' ? 'TÀI' : 'XỈU'} (${r.total} điểm).`);
    } else if (r.result === activeBet.side) {
      setMessage(`Chúc mừng! Bạn thắng +${money(activeBet.amount)} điểm.`);
    } else {
      setMessage(
        `Chưa may mắn! Kết quả là ${r.result === 'TAI' ? 'TÀI' : 'XỈU'} (${r.total} điểm).`
      );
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
    phase === 'shaking' || phase === 'betting' || phase === 'resolving'
      ? 'covering'
      : phase === 'ready'
        ? 'ready'
        : 'lifted';

  const activeSide = confirmedBet ? confirmedBet.side : side;

  const displayedTai =
    (confirmedBet?.side === 'TAI' ? confirmedBet.amount : 0) +
    (activeSide === 'TAI' && isBettingOpen ? bet : 0);

  const displayedXiu =
    (confirmedBet?.side === 'XIU' ? confirmedBet.amount : 0) +
    (activeSide === 'XIU' && isBettingOpen ? bet : 0);

  return (
    <main className="shell">
      <audio
        ref={audioRef}
        src="/audio/nhaccasino_thuatien.mp3"
        loop
        preload="auto"
      />
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">骰</span>
          <span>
            GOLDEN <b>LUCK</b>
            <small>Tài Xìu Casino - An phước</small>
          </span>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="admin-link"
            onClick={toggleMusic}
            style={{ cursor: 'pointer' }}
            title={musicOn ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
          >
            {musicOn ? '🔊 NHẠC' : '🔇 TẮT NHẠC'}
          </button>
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
                className="admin-link topup-btn"
                onClick={() => {
                  setTopupNotice('');
                  setTopupOpen(true);
                }}
                style={{ cursor: 'pointer' }}
              >
                + NẠP ĐIỂM
              </button>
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

      <nav className="game-menu" aria-label="Menu trò chơi">
        <Link href="/" className="game-menu-item active">
          🎲 TÀI XỈU
        </Link>
        <Link href="/baccarat" className="game-menu-item">
          🃏 BACCARAT
        </Link>
      </nav>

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

            <div className="tx-center-top-stack">
              <div className="tx-session-pill">
                {round ? `#${round.id.slice(-6).toUpperCase()}` : '#811437'}
              </div>
              <div
                className={`tx-timer-pill ${
                  (phase === 'betting' && countdown <= 5) ||
                  (phase === 'ready' && countdown <= 3)
                    ? 'urgent'
                    : ''
                }`}
              >
                {phase === 'shaking'
                  ? 'XÓC'
                  : phase === 'betting'
                    ? `${countdown}s`
                    : phase === 'resolving'
                      ? '...'
                      : phase === 'ready'
                        ? `${countdown}s`
                        : phase === 'revealed'
                          ? `${countdown}s`
                          : '—'}
              </div>
            </div>

            <div className="tx-icon-group">
              <span className="tx-status-badge">
                {phase === 'shaking'
                  ? 'ĐANG XÓC'
                  : phase === 'betting'
                    ? countdown <= 5
                      ? `KHÓA CƯỢC (${countdown}s)`
                      : `ĐẶT CƯỢC (${countdown}s)`
                    : phase === 'ready'
                      ? `MỞ NẶN (${countdown}s)`
                      : round
                        ? `${round.total} · ${round.result}`
                        : 'CHỜ ĐĂNG NHẬP'}
              </span>
            </div>
          </div>

          {showRules && (
            <div className="tx-rules-box">
              <b>Luật chơi phiên 30 giây:</b> Hệ thống tự động xóc đĩa ở đầu mỗi phiên. Bạn có{' '}
              <b>30 giây</b> để chọn cửa <b>TÀI (11–17)</b> hoặc <b>XỈU (4–10)</b> và bấm{' '}
              <b>ĐẶT CƯỢC</b>. Hết 30 giây, nắp che sẽ mở khóa để bạn <b>giữ &amp; kéo nặn</b> kết
              quả!
            </div>
          )}

          {/* 3-Column Arena: TAI | CENTER PIT + LID | XIU */}
          <div className="tx-arena">
            {/* Left: TAI */}
            <div
              className={`tx-side-panel tai ${
                activeSide === 'TAI' ? 'selected' : ''
              } ${phase === 'revealed' && round?.result === 'TAI' ? 'winner' : ''}`}
              onClick={() => canEditSide && setSide('TAI')}
            >
              <div className="tx-side-meta">11 – 17 ĐIỂM</div>
              <div className="tx-side-title tai-text">TÀI</div>
              <div className="tx-side-amount">◈ {money(displayedTai)}</div>
              <button
                type="button"
                className={`tx-side-btn ${activeSide === 'TAI' ? 'active' : ''}`}
                disabled={!canEditSide}
                onClick={(e) => {
                  e.stopPropagation();
                  if (canEditSide) setSide('TAI');
                }}
              >
                {confirmedBet?.side === 'TAI'
                  ? 'ĐÃ ĐẶT TÀI'
                  : side === 'TAI'
                    ? 'ĐANG CHỌN TÀI'
                    : 'CHỌN TÀI'}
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
                  aria-valuetext={phase === 'ready' ? 'Mở khóa nặn bát' : 'Đang đậy nắp'}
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
                  <span className="bowl-crest">
                    {phase === 'betting' ? `${countdown}s` : '骰'}
                  </span>
                  {phase === 'betting' && (
                    <span className="bowl-wait-tag">CHỜ MỞ NẶN</span>
                  )}
                  {phase === 'ready' && !isDragging && (
                    <span className="bowl-hint">KÉO NẮP ĐỂ NẶN</span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: XIU */}
            <div
              className={`tx-side-panel xiu ${
                activeSide === 'XIU' ? 'selected' : ''
              } ${phase === 'revealed' && round?.result === 'XIU' ? 'winner' : ''}`}
              onClick={() => canEditSide && setSide('XIU')}
            >
              <div className="tx-side-meta">4 – 10 ĐIỂM</div>
              <div className="tx-side-title xiu-text">XỈU</div>
              <div className="tx-side-amount">◈ {money(displayedXiu)}</div>
              <button
                type="button"
                className={`tx-side-btn ${activeSide === 'XIU' ? 'active' : ''}`}
                disabled={!canEditSide}
                onClick={(e) => {
                  e.stopPropagation();
                  if (canEditSide) setSide('XIU');
                }}
              >
                {confirmedBet?.side === 'XIU'
                  ? 'ĐÃ ĐẶT XỈU'
                  : side === 'XIU'
                    ? 'ĐANG CHỌN XỈU'
                    : 'CHỌN XỈU'}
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
              disabled={!isBettingOpen}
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
            disabled={!isBettingOpen || !currentUser || balance < 100}
          >
            ALL-IN
          </button>

          {phase === 'revealed' ? (
            <button
              type="button"
              className="pill-btn pill-bet"
              onClick={startNewRound}
            >
              XÓC PHIÊN MỚI
            </button>
          ) : (
            <button
              type="button"
              className="pill-btn pill-bet"
              onClick={handlePlaceBet}
              disabled={
                authLoading ||
                (currentUser && (!isBettingOpen || bet < 100))
              }
            >
              {authLoading
                ? 'ĐANG TẢI...'
                : !currentUser
                  ? 'ĐĂNG NHẬP'
                  : accountStatus === 'LOCKED'
                    ? 'ĐÃ KHÓA'
                    : phase === 'betting' && countdown <= 5
                      ? `KHÓA CƯỢC (${countdown}s)`
                      : confirmedBet
                        ? `CƯỢC THÊM (${countdown}s)`
                        : phase === 'ready'
                          ? 'KÉO NẮP NẶN'
                          : phase === 'shaking'
                            ? 'ĐANG XÓC...'
                            : 'ĐẶT CƯỢC'}
            </button>
          )}

          <button
            type="button"
            className="pill-btn pill-cancel"
            onClick={handleCancelBet}
            disabled={!isBettingOpen || (!confirmedBet && bet === 0)}
          >
            HỦY
          </button>
        </div>

        <p className="status">{message}</p>
      </section>

      <section className="history">
        <div>
          <span className="eyebrow">KẾT QUẢ &amp; CƯỢC ĐÃ ĐẶT</span>
          <h2>Lịch sử đặt cược ({historyList.length})</h2>
        </div>
        {historyList.length > 0 ? (
          <div style={{ display: 'grid', gap: 8 }}>
            {historyList.map((item) => (
              <div className="history-item" key={item.id}>
                <b>#{item.id.slice(-6).toUpperCase()}</b>
                <span>{item.dice.join(' · ')}</span>
                <strong>
                  {item.total} — {item.result}
                </strong>
                <span>
                  {item.betAmount > 0
                    ? `Đặt ${item.betSide === 'TAI' ? 'TÀI' : 'XỈU'} ${money(item.betAmount)} · ${
                        item.payout > 0 ? `Thắng +${money(item.payout - item.betAmount)}` : 'Thua'
                      }`
                    : 'Chỉ xem'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p>Chưa có phiên chơi nào.</p>
        )}
      </section>

      <footer>
        GOLDEN LUCK © 2026{' '}
        <span>Chỉ sử dụng điểm ảo · Không có giá trị quy đổi thành tiền</span>
      </footer>

      {topupOpen && (
        <div className="modal-backdrop" onClick={() => setTopupOpen(false)}>
          <div className="topup-modal" onClick={(e) => e.stopPropagation()}>
            <div className="topup-head">
              <div>
                <div className="eyebrow">✦ SEPAY · VIETQR TỰ ĐỘNG ✦</div>
                <h2>NẠP ĐIỂM QUA CHUYỂN KHOẢN</h2>
              </div>
              <button
                type="button"
                className="tx-circle-btn"
                onClick={() => setTopupOpen(false)}
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>

            <div className="topup-rate">
              Tỷ lệ quy đổi: <b>1 đồng = 1 điểm</b> (1.000đ = 1.000 điểm)
            </div>

            <div className="topup-presets">
              {[10000, 20000, 50000, 100000, 500000, 1000000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className={`tx-rect-chip ${topupAmount === amt ? 'active-chip' : ''}`}
                  onClick={() => {
                    setTopupAmount(amt);
                    setTopupInput(String(amt));
                  }}
                >
                  {money(amt)}đ
                </button>
              ))}
            </div>

            <div className="topup-custom">
              <label htmlFor="topup-amt">SỐ TIỀN NẠP (VNĐ) = SỐ ĐIỂM NHẬN</label>
              <input
                id="topup-amt"
                type="text"
                inputMode="numeric"
                placeholder="Nhập số tiền (tối thiểu 1.000đ)"
                value={topupInput}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  setTopupInput(digits);
                  const num = Number(digits);
                  if (num >= 1000) {
                    setTopupAmount(num);
                  }
                }}
                onBlur={() => {
                  const num = Number(topupInput);
                  const normalized = num >= 1000 ? num : 1000;
                  setTopupAmount(normalized);
                  setTopupInput(String(normalized));
                }}
              />
            </div>

            {topupNotice && <div className="topup-success">{topupNotice}</div>}

            {topupLoading && !topupInfo ? (
              <p className="status">Đang tải mã VietQR...</p>
            ) : topupInfo && !topupInfo.configured ? (
              <div className="topup-warning">
                Chưa cấu hình tài khoản ngân hàng nhận tiền trong biến môi trường (
                <code>SEPAY_BANK_CODE</code>, <code>SEPAY_ACCOUNT_NUMBER</code>,{' '}
                <code>SEPAY_ACCOUNT_NAME</code>). Hãy điền vào <code>.env.local</code> và Vercel rồi
                tải lại.
              </div>
            ) : topupInfo?.configured ? (
              <div className="topup-qr-grid">
                <div className="topup-qr-box">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`https://img.vietqr.io/image/${encodeURIComponent(
                      topupInfo.bank.bankCode
                    )}-${encodeURIComponent(
                      topupInfo.bank.accountNumber
                    )}-compact2.png?amount=${topupAmount}&addInfo=${encodeURIComponent(
                      activeTransferContent || topupInfo.transferContent
                    )}&accountName=${encodeURIComponent(topupInfo.bank.accountName || '')}`}
                    alt="Mã QR chuyển khoản VietQR"
                  />
                </div>
                <div className="topup-bank-info">
                  <div>
                    <span>NGÂN HÀNG</span>
                    <strong>{topupInfo.bank.bankCode}</strong>
                  </div>
                  <div>
                    <span>SỐ TÀI KHOẢN</span>
                    <strong>{topupInfo.bank.accountNumber}</strong>
                  </div>
                  {topupInfo.bank.accountName && (
                    <div>
                      <span>CHỦ TÀI KHOẢN</span>
                      <strong>{topupInfo.bank.accountName}</strong>
                    </div>
                  )}
                  <div>
                    <span>SỐ TIỀN / ĐIỂM NHẬN</span>
                    <strong>
                      {money(topupAmount)}đ → +{money(topupAmount)} điểm
                    </strong>
                  </div>
                  <div>
                    <span>NỘI DUNG CHUYỂN KHOẢN (BẮT BUỘC)</span>
                    <div className="copy-row">
                      <code>{activeTransferContent || topupInfo.transferContent}</code>
                      <button
                        type="button"
                        className="mini-copy"
                        onClick={() => {
                          const codeText = activeTransferContent || topupInfo.transferContent;
                          navigator.clipboard?.writeText(codeText);
                          setTopupNotice(`Đã copy nội dung: ${codeText}`);
                        }}
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        className="mini-copy"
                        onClick={() => fetchTopupInfo(false, true)}
                        title="Tạo mã giao dịch mới"
                      >
                        Mã mới
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pill-btn pill-bet"
                    style={{ width: '100%', minWidth: 0, padding: '10px 14px', fontSize: 13 }}
                    onClick={() => fetchTopupInfo(false, false)}
                  >
                    ↻ KIỂM TRA GIAO DỊCH
                  </button>
                </div>
              </div>
            ) : null}

            {topupInfo?.transactions?.length > 0 && (
              <div className="topup-history">
                <h4>Lịch sử nạp gần đây</h4>
                <div className="topup-history-list">
                  {topupInfo.transactions.slice(0, 5).map((tx) => (
                    <div key={tx.id} className="topup-tx-row">
                      <span>{money(tx.amount)}đ</span>
                      <b>+{money(tx.pointsAdded)} điểm</b>
                      <small>{tx.gateway || 'Bank'}</small>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
