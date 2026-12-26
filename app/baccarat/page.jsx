'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import './baccarat.css';

const money = (n) => new Intl.NumberFormat('vi-VN').format(n || 0);

const BETTING_SECONDS = 15;
const LOCK_CUTOFF_SECONDS = 2;
const REVEAL_PAUSE_SECONDS = 5;
const ROAD_ROWS = 6;
const MIN_ROAD_COLS = 18;

function buildBigRoad(rounds) {
  const chronological = rounds.slice().reverse();
  const grid = new Map(); // "col,row" -> { result, ties, label }
  let col = 0;
  let row = 0;
  let streakStartCol = 0;
  let lastSide = null;
  let lastCoord = null;
  let maxCol = MIN_ROAD_COLS - 1;

  for (const r of chronological) {
    if (r.result === 'TIE') {
      if (lastCoord) {
        const prev = grid.get(`${lastCoord.col},${lastCoord.row}`);
        if (prev) prev.ties += 1;
      } else {
        grid.set('0,0', { result: 'TIE', ties: 1, label: 'T' });
        lastCoord = { col: 0, row: 0 };
      }
      continue;
    }

    if (!lastSide) {
      col = 0;
      row = 0;
      streakStartCol = 0;
    } else if (r.result === lastSide) {
      if (row + 1 < ROAD_ROWS && !grid.has(`${col},${row + 1}`)) {
        row += 1;
      } else {
        col += 1;
      }
    } else {
      streakStartCol += 1;
      while (grid.has(`${streakStartCol},0`)) {
        streakStartCol += 1;
      }
      col = streakStartCol;
      row = 0;
    }

    lastSide = r.result;
    lastCoord = { col, row };
    if (col > maxCol) maxCol = col;
    grid.set(`${col},${row}`, {
      result: r.result,
      ties: 0,
      label: r.result === 'PLAYER' ? 'P' : 'B',
    });
  }

  return { grid, totalCols: maxCol + 1 };
}

const CHIPS = [
  { value: 100, label: '100' },
  { value: 500, label: '500' },
  { value: 1000, label: '1K' },
  { value: 2000, label: '2K' },
  { value: 5000, label: '5K' },
  { value: 10000, label: '10K' },
  { value: 50000, label: '50K' },
  {value: 100000, label: '100K' },
  {value: 500000, label: '500K' }


];

function PlayingCard({ card, flipped }) {
  const isRed = card && (card.suit === '♥' || card.suit === '♦');
  return (
    <div className="card-slot">
      <div className={`card-inner ${flipped && card ? 'is-flipped' : ''}`}>
        <div className="card-face back">
          <span>骰</span>
        </div>
        <div className={`card-face front ${isRed ? 'red' : ''}`}>
          {card && (
            <>
              <div className="card-corner">
                {card.rank}
                <div>{card.suit}</div>
              </div>
              <div className="card-suit">{card.suit}</div>
              <div className="card-corner bottom">
                {card.rank}
                <div>{card.suit}</div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function BaccaratPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [accountStatus, setAccountStatus] = useState('ACTIVE');
  const [balance, setBalance] = useState(10000);
  const [bet, setBet] = useState(500);
  const [side, setSide] = useState('PLAYER'); // 'PLAYER' | 'BANKER' | 'TIE'
  const [confirmedBet, setConfirmedBet] = useState(null); // { side, amount }
  // phase: 'idle' | 'betting' | 'dealing' | 'revealed'
  const [phase, setPhase] = useState('idle');
  const [countdown, setCountdown] = useState(BETTING_SECONDS);
  const [round, setRound] = useState(null);
  const [dealtP, setDealtP] = useState(0);
  const [dealtB, setDealtB] = useState(0);
  const [flippedP, setFlippedP] = useState(0);
  const [flippedB, setFlippedB] = useState(0);
  const [historyList, setHistoryList] = useState([]);
  const [musicOn, setMusicOn] = useState(true);
  const [message, setMessage] = useState('Đang chuẩn bị bàn Baccarat...');
  const audioRef = useRef(null);
  const confirmedBetRef = useRef(null);
  const animTimersRef = useRef([]);

  const clearAnimTimers = useCallback(() => {
    animTimersRef.current.forEach((t) => clearTimeout(t));
    animTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearAnimTimers();
  }, [clearAnimTimers]);

  useEffect(() => {
    confirmedBetRef.current = confirmedBet;
  }, [confirmedBet]);

  const startNewRound = useCallback(() => {
    clearAnimTimers();
    setConfirmedBet(null);
    confirmedBetRef.current = null;
    setRound(null);
    setDealtP(0);
    setDealtB(0);
    setFlippedP(0);
    setFlippedB(0);
    setCountdown(BETTING_SECONDS);
    setPhase('betting');
    setMessage('Phiên mới! Bạn có 15 giây để đặt cược (khóa cược ở 2s cuối).');
  }, [clearAnimTimers]);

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
          fetch('/api/baccarat/history')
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
          setMessage('Vui lòng đăng nhập để bắt đầu chơi Baccarat.');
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

  // 15s Betting Countdown -> Deal cards
  useEffect(() => {
    if (phase !== 'betting') return;
    if (countdown <= 0) {
      setPhase('dealing');
      setMessage('Đang chia bài...');
      const activeBet = confirmedBetRef.current;

      fetch('/api/baccarat/deal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          betSide: activeBet?.side || null,
          betAmount: activeBet?.amount || 0,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (!data.success) throw new Error(data.message || 'Không thể chia bài.');

          const r = data.round;
          setRound(r);
          setDealtP(0);
          setDealtB(0);
          setFlippedP(0);
          setFlippedB(0);
          clearAnimTimers();

          const schedule = (fn, ms) => {
            const id = setTimeout(fn, ms);
            animTimersRef.current.push(id);
          };

          // 1. Deal initial 4 cards alternating: P1 -> B1 -> P2 -> B2
          schedule(() => setDealtP(1), 220);
          schedule(() => setDealtB(1), 480);
          schedule(() => setDealtP(2), 740);
          schedule(() => setDealtB(2), 1000);

          // 2. Flip initial 4 cards one by one
          schedule(() => {
            setFlippedP(1);
            setMessage('Đang mở bài Player...');
          }, 1400);
          schedule(() => setFlippedP(2), 1800);
          schedule(() => {
            setFlippedB(1);
            setMessage('Đang mở bài Banker...');
          }, 2200);
          schedule(() => setFlippedB(2), 2600);

          // 3. Deal & flip 3rd card(s) if drawn
          let cursor = 3000;
          if (r.playerCards.length > 2) {
            const tDealP3 = cursor;
            const tFlipP3 = cursor + 420;
            schedule(() => {
              setDealtP(3);
              setMessage('Player rút lá thứ 3...');
            }, tDealP3);
            schedule(() => setFlippedP(3), tFlipP3);
            cursor = tFlipP3 + 420;
          }

          if (r.bankerCards.length > 2) {
            const tDealB3 = cursor;
            const tFlipB3 = cursor + 420;
            schedule(() => {
              setDealtB(3);
              setMessage('Banker rút lá thứ 3...');
            }, tDealB3);
            schedule(() => setFlippedB(3), tFlipB3);
            cursor = tFlipB3 + 420;
          }

          // 4. Finalize round after all cards are revealed
          schedule(() => {
            setHistoryList((prev) => [r, ...prev].slice(0, 40));
            if (typeof data.balance === 'number') setBalance(data.balance);
            setCountdown(REVEAL_PAUSE_SECONDS);
            setPhase('revealed');

            if (!activeBet) {
              setMessage(
                `Kết quả: ${r.result} (Player ${r.playerScore} - Banker ${r.bankerScore}).`
              );
            } else if (r.result === activeBet.side) {
              const profit = r.payout - activeBet.amount;
              setMessage(`Chúc mừng! Cửa ${r.result} thắng (+${money(profit)} điểm).`);
            } else if (
              r.result === 'TIE' &&
              (activeBet.side === 'PLAYER' || activeBet.side === 'BANKER')
            ) {
              setMessage(
                `Kết quả HÒA (${r.playerScore} - ${r.bankerScore})! Hoàn lại ${money(activeBet.amount)} điểm.`
              );
            } else {
              setMessage(
                `Chưa thắng! Kết quả là ${r.result} (Player ${r.playerScore} - Banker ${r.bankerScore}).`
              );
            }
          }, cursor + 150);
        })
        .catch((err) => {
          if (activeBet?.amount) {
            setBalance((v) => v + activeBet.amount);
          }
          setConfirmedBet(null);
          setMessage(err.message);
          setCountdown(BETTING_SECONDS);
          setPhase('betting');
        });
      return;
    }

    const timer = setTimeout(() => {
      setCountdown((c) => c - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [phase, countdown]);

  // 5s Reveal pause -> Next round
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

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = 0.35;
    if (!musicOn) {
      audio.pause();
      return;
    }
    const tryPlay = () => audio.play().catch(() => {});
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

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  const isBettingOpen =
    phase === 'betting' && countdown > LOCK_CUTOFF_SECONDS && accountStatus !== 'LOCKED';
  const canEditSide = isBettingOpen && !confirmedBet;

  function addChip(amount) {
    if (!isBettingOpen) return;
    setBet((prev) => Math.min(balance || prev + amount, (prev || 0) + amount));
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
      setMessage('Đã hủy cược phiên này và hoàn lại điểm.');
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
      `Đã đặt tổng ${money(nextTotal)} điểm vào cửa ${targetSide}. Có thể cược thêm trước khi còn 2s!`
    );
  }

  const activeSide = confirmedBet ? confirmedBet.side : side;
  const bigRoad = buildBigRoad(historyList);

  return (
    <main className="shell">
      <audio ref={audioRef} src="/audio/nhaccasino_thuatien.mp3" loop preload="auto" />

      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">骰</span>
          <span>
            GOLDEN <b>LUCK</b>
            <small>CASINO CLUB · VIRTUAL PLAY</small>
          </span>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="admin-link"
            onClick={toggleMusic}
            style={{ cursor: 'pointer' }}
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
        <Link href="/" className="game-menu-item">
          🎲 TÀI XỈU
        </Link>
        <Link href="/baccarat" className="game-menu-item active">
          🃏 BACCARAT
        </Link>
      </nav>

      <section className="bac-board-wrap">
        <div className="bac-table">
          <div className="bac-top">
            <span className="tx-session-pill">
              {round ? `#${round.id.slice(-6).toUpperCase()}` : '#BACCARAT'}
            </span>
            <div className="tx-center-top-stack">
              <span className="bac-title">✦ BACCARAT · CHUẨN CASINO ✦</span>
              <span
                className={`tx-timer-pill ${
                  phase === 'betting' && countdown <= LOCK_CUTOFF_SECONDS ? 'urgent' : ''
                }`}
              >
                {phase === 'betting'
                  ? `${countdown}s`
                  : phase === 'dealing'
                    ? 'CHIA BÀI'
                    : phase === 'revealed'
                      ? `${countdown}s`
                      : '—'}
              </span>
            </div>
            <span className="tx-status-badge">
              {phase === 'betting'
                ? countdown <= LOCK_CUTOFF_SECONDS
                  ? `KHÓA CƯỢC (${countdown}s)`
                  : `ĐẶT CƯỢC (${countdown}s)`
                : phase === 'dealing'
                  ? 'ĐANG CHIA BÀI'
                  : round
                    ? round.result
                    : 'SẴN SÀNG'}
            </span>
          </div>

          <div className="bac-hands">
            <div className={`bac-hand-box ${phase === 'revealed' && round?.result === 'PLAYER' ? 'winner' : ''}`}>
              <div className="bac-hand-head player">
                <span>PLAYER (NHÀ CON)</span>
                <span className="bac-score-badge">
                  {round && flippedP > 0
                    ? `${round.playerCards
                        .slice(0, flippedP)
                        .reduce((s, c) => s + c.points, 0) % 10} Đ`
                    : '—'}
                </span>
              </div>
              <div className="bac-cards-row">
                {round ? (
                  round.playerCards
                    .slice(0, dealtP)
                    .map((c, idx) => (
                      <PlayingCard key={idx} card={c} flipped={idx < flippedP} />
                    ))
                ) : (
                  <>
                    <PlayingCard flipped={false} />
                    <PlayingCard flipped={false} />
                  </>
                )}
              </div>
            </div>

            <div className="bac-vs">VS</div>

            <div className={`bac-hand-box ${phase === 'revealed' && round?.result === 'BANKER' ? 'winner' : ''}`}>
              <div className="bac-hand-head banker">
                <span>BANKER (NHÀ CÁI)</span>
                <span className="bac-score-badge">
                  {round && flippedB > 0
                    ? `${round.bankerCards
                        .slice(0, flippedB)
                        .reduce((s, c) => s + c.points, 0) % 10} Đ`
                    : '—'}
                </span>
              </div>
              <div className="bac-cards-row">
                {round ? (
                  round.bankerCards
                    .slice(0, dealtB)
                    .map((c, idx) => (
                      <PlayingCard key={idx} card={c} flipped={idx < flippedB} />
                    ))
                ) : (
                  <>
                    <PlayingCard flipped={false} />
                    <PlayingCard flipped={false} />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="bac-zones">
            <button
              type="button"
              className={`bac-zone player ${activeSide === 'PLAYER' ? 'selected' : ''}`}
              onClick={() => canEditSide && setSide('PLAYER')}
              disabled={!canEditSide}
            >
              <strong>PLAYER</strong>
              <span>Tỷ lệ 1 : 1</span>
              {confirmedBet?.side === 'PLAYER' && (
                <span className="wing-bet">ĐẶT: ◈ {money(confirmedBet.amount)}</span>
              )}
            </button>
            <button
              type="button"
              className={`bac-zone tie ${activeSide === 'TIE' ? 'selected' : ''}`}
              onClick={() => canEditSide && setSide('TIE')}
              disabled={!canEditSide}
            >
              <strong>TIE (HÒA)</strong>
              <span>Tỷ lệ 1 : 8</span>
              {confirmedBet?.side === 'TIE' && (
                <span className="wing-bet">ĐẶT: ◈ {money(confirmedBet.amount)}</span>
              )}
            </button>
            <button
              type="button"
              className={`bac-zone banker ${activeSide === 'BANKER' ? 'selected' : ''}`}
              onClick={() => canEditSide && setSide('BANKER')}
              disabled={!canEditSide}
            >
              <strong>BANKER</strong>
              <span>Tỷ lệ 1 : 0.95</span>
              {confirmedBet?.side === 'BANKER' && (
                <span className="wing-bet">ĐẶT: ◈ {money(confirmedBet.amount)}</span>
              )}
            </button>
          </div>

          <div className="big-road-wrap" title="Biểu đồ cầu Baccarat (Cầu lớn)">
            <div className="big-road-head">
              <span>BIỂU ĐỒ CẦU (BIG ROAD)</span>
              <div className="big-road-legend">
                <span style={{ color: '#57c3eb' }}>● P: Player</span>
                <span style={{ color: '#f36e6a' }}>● B: Banker</span>
                <span style={{ color: '#6bce8d' }}>● T: Hòa</span>
              </div>
            </div>
            <div className="big-road-grid">
              {Array.from({ length: bigRoad.totalCols }).map((_, cIdx) =>
                Array.from({ length: ROAD_ROWS }).map((__, rIdx) => {
                  const cell = bigRoad.grid.get(`${cIdx},${rIdx}`);
                  return (
                    <div key={`${cIdx}-${rIdx}`} className="big-road-cell">
                      {cell && (
                        <>
                          <span className={`road-ring ${cell.result.toLowerCase()}`}>
                            {cell.label}
                          </span>
                          {cell.ties > 0 && cell.result !== 'TIE' && (
                            <span className="road-tie-badge">{cell.ties}</span>
                          )}
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="tx-chip-strip">
          {CHIPS.map((c) => (
            <button
              key={c.value}
              type="button"
              className="tx-rect-chip"
              onClick={() => addChip(c.value)}
              disabled={!isBettingOpen}
            >
              +{c.label}
            </button>
          ))}
        </div>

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
            <button type="button" className="pill-btn pill-bet" onClick={startNewRound}>
              PHIÊN MỚI ({countdown}s)
            </button>
          ) : (
            <button
              type="button"
              className="pill-btn pill-bet"
              onClick={handlePlaceBet}
              disabled={authLoading || (currentUser && (!isBettingOpen || bet < 100))}
            >
              {authLoading
                ? 'ĐANG TẢI...'
                : !currentUser
                  ? 'ĐĂNG NHẬP'
                  : accountStatus === 'LOCKED'
                    ? 'ĐÃ KHÓA'
                    : phase === 'dealing'
                      ? 'ĐANG CHIA BÀI...'
                      : phase === 'betting' && countdown <= LOCK_CUTOFF_SECONDS
                        ? `KHÓA CƯỢC (${countdown}s)`
                        : confirmedBet
                          ? `CƯỢC THÊM (${money(bet)})`
                          : `ĐẶT CƯỢC (${money(bet)})`}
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
          <span className="eyebrow">LỊCH SỬ BACCARAT</span>
          <h2>Lịch sử đặt cược ({historyList.length})</h2>
        </div>
        {historyList.length > 0 ? (
          <div style={{ display: 'grid', gap: 8 }}>
            {historyList.map((item) => (
              <div className="history-item" key={item.id}>
                <b>#{item.id.slice(-6).toUpperCase()}</b>
                <span>
                  P: {item.playerScore}đ · B: {item.bankerScore}đ
                </span>
                <strong>{item.result}</strong>
                <span>
                  {item.betAmount > 0
                    ? `Đặt ${item.betSide} ${money(item.betAmount)} · ${
                        item.payout > item.betAmount
                          ? `Thắng +${money(item.payout - item.betAmount)}`
                          : item.payout === item.betAmount
                            ? 'Hoàn tiền'
                            : 'Thua'
                      }`
                    : 'Chỉ xem'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p>Chưa có ván Baccarat nào.</p>
        )}
      </section>

      <footer>
        GOLDEN LUCK © 2026{' '}
        <span>Chỉ sử dụng điểm ảo · Không có giá trị quy đổi thành tiền</span>
      </footer>
    </main>
  );
}
