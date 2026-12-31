// 連線房間：以 PeerJS 公用伺服器交換連線資訊，對戰資料由兩台裝置直接互傳（連不上時經中繼）。
// 送出的只有亂數房號與遊戲資料。
import { Peer } from 'peerjs';
const PRE = 'xiaojinlu-duel-', wait = 20000;
const ERR = { 'peer-unavailable': '找不到這個房間，請確認房號，或請對方重新開房。', network: '連不上配對伺服器，請檢查網路後再試。', 'server-error': '配對伺服器暫時無法使用，請稍後再試。', 'browser-incompatible': '這個瀏覽器不支援聯機，請改用 Chrome、Safari 或 Edge。', webrtc: '兩台裝置無法建立連線，請換個網路（例如改用同一個 Wi-Fi）再試。' };
export const newCode = () => String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);

export function openRoom({ code, host, on }) {
  let peer, conn = null, closed = false, tries = 0, timer = 0;
  const R = { role: host ? 'host' : 'guest', code, last: 0, get open() { return !!conn?.open; }, get busy() { return (conn?.dataChannel?.bufferedAmount || 0) > 120000; },
    send(o) { if (conn?.open) try { conn.send(JSON.stringify(o)); } catch (e) { console.warn(e); } },
    close() { if (closed) return; closed = true; clearTimeout(timer); clearInterval(beat); try { conn?.close(); } catch {} peer?.destroy(); } };
  const fail = t => { if (closed) return; R.close(); on.error(t); };
  const attach = c => {
    conn = c; c.on('open', () => { clearTimeout(timer); R.last = performance.now(); on.open(); });
    c.on('data', d => { if (closed || conn !== c) return; R.last = performance.now(); let m; try { m = JSON.parse(d); } catch { return; } if (m && typeof m === 'object' && m.t !== 'p') on.message(m); });
    c.on('close', () => { if (conn === c && !closed) { conn = null; on.lost(); } }); c.on('error', e => { console.warn(e); });
  };
  const start = () => {
    peer = host ? new Peer(PRE + R.code) : new Peer();
    peer.on('open', () => { if (closed) return; if (host) on.ready(R.code); else { attach(peer.connect(PRE + code, { reliable: true, serialization: 'raw' })); timer = setTimeout(() => fail(ERR.webrtc), wait); } });
    if (host) peer.on('connection', c => { if (conn) { c.on('open', () => { c.send(JSON.stringify({ t: 'full' })); setTimeout(() => c.close(), 500); }); return; } attach(c); });
    peer.on('disconnected', () => { if (!closed && !peer.destroyed) setTimeout(() => { if (!closed && !peer.destroyed) peer.reconnect(); }, 1500); });
    peer.on('error', e => { if (closed) return; if (e.type === 'unavailable-id' && tries++ < 4) { peer.destroy(); R.code = newCode(); return start(); } if (conn?.open) return console.warn(e); fail(ERR[e.type] || `連線失敗（${e.type}）。`); });
  };
  const beat = setInterval(() => R.send({ t: 'p' }), 1000); start(); return R;
}
