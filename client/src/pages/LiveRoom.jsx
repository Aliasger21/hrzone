import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { connectSocket } from '../lib/socket.js';
import { Alert, Spinner, PageHeader } from '../components/ui.jsx';
import { dateParts } from '../components/ClassItem.jsx';

// A plain placeholder picture for teachers without a camera, so they can still teach and share their screen.
function placeholderTrack() {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 720;
  const g = c.getContext('2d');
  const draw = () => { g.fillStyle = '#1c1917'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#f97316'; g.font = 'bold 72px sans-serif'; g.textAlign = 'center'; g.fillText('HR Zone Live Class', 640, 380); };
  draw();
  const t = setInterval(draw, 500);
  const track = c.captureStream(2).getVideoTracks()[0];
  track.addEventListener('ended', () => clearInterval(t));
  return track;
}

async function acquireMedia() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera and microphone need a secure page (https) or localhost.');
  let notice = '';
  let s;
  try {
    s = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: true });
  } catch {
    try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { s = new MediaStream(); }
    s.addTrack(placeholderTrack());
    notice = s.getAudioTracks().length ? 'No camera found, so a placeholder picture is shown. You can still teach with audio.' : 'No camera or microphone found. Students will see a placeholder; you can still share your screen.';
  }
  return { stream: s, notice };
}

// Students may join in listen-only mode if they deny permissions, but when allowed,
// their microphone and camera are sent to the teacher over the same WebRTC connection.
async function acquireStudentMedia() {
  if (!navigator.mediaDevices?.getUserMedia) return { stream: new MediaStream(), notice: 'Camera and microphone require HTTPS or localhost. You joined in listen-only mode.' };
  try { return { stream: await navigator.mediaDevices.getUserMedia({ video: { width: 960 }, audio: true }), notice: '' }; }
  catch {
    let stream = new MediaStream();
    let audio = false, video = false;
    try { const a = await navigator.mediaDevices.getUserMedia({ audio: true }); a.getAudioTracks().forEach((t) => stream.addTrack(t)); audio = true; } catch { /* microphone permission/device unavailable */ }
    try { const v = await navigator.mediaDevices.getUserMedia({ video: { width: 960 } }); v.getVideoTracks().forEach((t) => stream.addTrack(t)); video = true; } catch { /* camera permission/device unavailable */ }
    const notice = audio && video ? '' : audio ? 'Your microphone is on, but camera access was unavailable.' : video ? 'Your camera is on, but microphone access was unavailable.' : 'You joined in listen-only mode. Allow camera and microphone access in your browser to participate on video/audio.';
    return { stream, notice };
  }
}

function MediaTile({ stream, name, muted = false, self = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !stream) return undefined;
    ref.current.srcObject = stream;
    ref.current.play().catch(() => {});
    return () => { if (ref.current) ref.current.srcObject = null; };
  }, [stream]);
  const hasVideo = !!stream?.getVideoTracks().length;
  return <div className={`media-tile ${self ? 'self' : ''}`}>
    <video ref={ref} autoPlay playsInline muted={muted} className={hasVideo ? '' : 'audio-only'} />
    {!hasVideo && <div className="media-avatar">{(name || '?').charAt(0).toUpperCase()}</div>}
    <span>{name || 'Participant'}{self ? ' · You' : ''}</span>
  </div>;
}

export default function LiveRoom() {
  const { id } = useParams();
  const { user } = useAuth();
  const back = user.role === 'student' ? '/student/live' : '/panel/live';
  const [cls, setCls] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const [phase, setPhase] = useState('lobby'); // lobby | live | ended
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [role, setRole] = useState(null);
  const [people, setPeople] = useState([]);
  const [chat, setChat] = useState([]);
  const [tab, setTab] = useState('chat');
  const [text, setText] = useState('');
  const [hostOnline, setHostOnline] = useState(false);
  const [remote, setRemote] = useState(null);
  const [remoteStudents, setRemoteStudents] = useState({});
  const [localPreview, setLocalPreview] = useState(null);
  const [conn, setConn] = useState('');
  const [needUnmute, setNeedUnmute] = useState(false);
  const [hand, setHand] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [wbOpen, setWbOpen] = useState(false);
  const [wbColor, setWbColor] = useState('#f47732');
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef(null);
  const drawingRef = useRef(null);

  const socketRef = useRef(null);
  const peers = useRef(new Map());
  const streamRef = useRef(null);
  const camTrack = useRef(null);
  const screenTrack = useRef(null);
  const pcRef = useRef(null);
  const queued = useRef([]);
  const iceRef = useRef([]);
  const videoRef = useRef(null);
  const stageRef = useRef(null);
  const logRef = useRef(null);
  const isHost = !!cls?.isHost;

  /* ----- load class (and keep polling while it has not started) ----- */
  const loadClass = useCallback(() => api.get(`/classes/${id}`).then(setCls).catch((e) => setLoadErr(e.message)), [id]);
  useEffect(() => { loadClass(); }, [loadClass]);
  useEffect(() => {
    if (phase !== 'lobby' || isHost) return undefined;
    const t = setInterval(loadClass, 5000);
    return () => clearInterval(t);
  }, [phase, isHost, loadClass]);

  /* ----- teacher: camera preview in the lobby ----- */
  const previewRef = useRef(null);
  useEffect(() => {
    if (!isHost || phase !== 'lobby') return undefined;
    let dead = false;
    acquireMedia().then(({ stream, notice: n }) => {
      if (dead) { stream.getTracks().forEach((t) => t.stop()); return; }
      streamRef.current = stream;
      setLocalPreview(stream);
      camTrack.current = stream.getVideoTracks()[0];
      setNotice(n);
      if (previewRef.current) previewRef.current.srcObject = stream;
    }).catch((e) => setError(e.message));
    return () => { dead = true; };
  }, [isHost, phase]);

  /* ----- clean up everything when leaving ----- */
  const teardown = useCallback(() => {
    peers.current.forEach((pc) => pc.close()); peers.current.clear();
    pcRef.current?.close(); pcRef.current = null;
    socketRef.current?.emit('leave'); socketRef.current?.disconnect(); socketRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    screenTrack.current?.stop();
    streamRef.current = null;
    camTrack.current = null;
    setRemoteStudents({});
    setLocalPreview(null);
  }, []);
  useEffect(() => teardown, [teardown]);

  /* ----- show the teacher's video to the student ----- */
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !remote) return;
    v.srcObject = remote;
    v.play().catch(() => { v.muted = true; setNeedUnmute(true); v.play().catch(() => {}); });
  }, [remote, phase]);
  useEffect(() => {
    if (phase === 'live' && role === 'host' && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current;
  }, [phase, role]);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [chat, tab]);

  /* ----- teacher side: one connection per student ----- */
  const offerTo = async (socket, viewerId) => {
    peers.current.get(viewerId)?.close();
    const pc = new RTCPeerConnection({ iceServers: iceRef.current });
    peers.current.set(viewerId, pc);
    streamRef.current.getTracks().forEach((t) => pc.addTrack(t, streamRef.current));
    if (!streamRef.current.getAudioTracks().length) pc.addTransceiver('audio', { direction: 'sendrecv' });
    pc.ontrack = (e) => {
      const incoming = e.streams?.[0] || new MediaStream([e.track]);
      setRemoteStudents((prev) => ({ ...prev, [viewerId]: incoming }));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        setRemoteStudents((prev) => { const next = { ...prev }; delete next[viewerId]; return next; });
      }
    };
    pc.onicecandidate = (e) => e.candidate && socket.emit('signal', { to: viewerId, data: { candidate: e.candidate } });
    await pc.setLocalDescription(await pc.createOffer());
    socket.emit('signal', { to: viewerId, data: { sdp: pc.localDescription } });
  };

  /* ----- student side: answer the teacher's offer ----- */
  const answerHost = async (socket, from, sdp) => {
    pcRef.current?.close();
    const pc = new RTCPeerConnection({ iceServers: iceRef.current });
    pcRef.current = pc;
    queued.current = [];
    pc.ontrack = (e) => setRemote(e.streams?.[0] || new MediaStream([e.track]));
    pc.onicecandidate = (e) => e.candidate && socket.emit('signal', { to: from, data: { candidate: e.candidate } });
    pc.onconnectionstatechange = () => setConn(pc.connectionState);
    await pc.setRemoteDescription(sdp);
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => pc.addTrack(t, streamRef.current));
    for (const c of queued.current) await pc.addIceCandidate(c).catch(() => {});
    queued.current = [];
    await pc.setLocalDescription(await pc.createAnswer());
    socket.emit('signal', { to: from, data: { sdp: pc.localDescription } });
  };

  const enter = async () => {
    setError(''); setBusy(true);
    try {
      if (isHost) {
        if (!streamRef.current) throw new Error('Camera is not ready yet. Please allow camera and microphone access.');
        await api.post(`/classes/${id}/start`);
      } else if (!streamRef.current) {
        const media = await acquireStudentMedia();
        streamRef.current = media.stream;
        camTrack.current = media.stream.getVideoTracks()[0] || null;
        setLocalPreview(media.stream);
        if (media.notice) setNotice(media.notice);
      }
      const socket = connectSocket();
      socketRef.current = socket;
      socket.on('connect_error', () => { setError('Could not connect to the live server. Is the backend running?'); setBusy(false); });
      socket.on('participants', setPeople);
      socket.on('chat', (m) => setChat((c) => [...c.slice(-99), m]));
      socket.on('signal', async ({ from, data }) => {
        try {
          if (isHost) {
            const pc = peers.current.get(from);
            if (!pc) return;
            if (data.sdp) await pc.setRemoteDescription(data.sdp);
            else if (data.candidate) await pc.addIceCandidate(data.candidate).catch(() => {});
          } else if (data.sdp) {
            await answerHost(socket, from, data.sdp);
          } else if (data.candidate) {
            if (pcRef.current?.remoteDescription) await pcRef.current.addIceCandidate(data.candidate).catch(() => {});
            else queued.current.push(data.candidate);
          }
        } catch (e) { console.warn('signal error', e); }
      });
      socket.on('viewer-joined', ({ id: vid }) => offerTo(socket, vid));
      socket.on('viewer-left', ({ id: vid }) => { peers.current.get(vid)?.close(); peers.current.delete(vid); setRemoteStudents((prev) => { const next = { ...prev }; delete next[vid]; return next; }); });
      socket.on('host-left', () => { setHostOnline(false); setRemote(null); setConn(''); pcRef.current?.close(); pcRef.current = null; });
      socket.on('class-ended', () => { teardown(); setPhase('ended'); });
      socket.on('kicked', () => { teardown(); setError('You were removed from the live class by the host.'); setPhase('lobby'); });
      socket.on('replaced', () => { teardown(); setError('You opened this class in another tab, so this tab was disconnected.'); setPhase('lobby'); });
      socket.on('wb-draw', (s) => drawStrokeOnCanvas(s));
      socket.on('wb-clear', () => { const c = canvasRef.current; if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height); });

      socket.emit('join', { classId: id }, (res) => {
        setBusy(false);
        if (res.error) { setError(res.error); teardown(); return; }
        iceRef.current = res.iceServers;
        setRole(res.role); setChat(res.chat); setPeople(res.people); setHostOnline(res.hostOnline || res.role === 'host');
        setPhase('live');
        if (res.strokes?.length) setTimeout(() => res.strokes.forEach(drawStrokeOnCanvas), 150);
      });
    } catch (e) {
      setBusy(false); setError(e.message);
    }
  };

  /* ----- participant media controls ----- */
  const toggleMic = () => {
    const tracks = streamRef.current?.getAudioTracks() || [];
    if (!tracks.length) return;
    const next = !tracks[0].enabled;
    tracks.forEach((t) => { t.enabled = next; });
    setMicOn(next);
  };
  const toggleCam = () => {
    if (camTrack.current) { camTrack.current.enabled = !camTrack.current.enabled; setCamOn(camTrack.current.enabled); }
  };
  const swapVideo = (newTrack) => {
    const s = streamRef.current;
    s.getVideoTracks().forEach((t) => s.removeTrack(t));
    s.addTrack(newTrack);
    setLocalPreview(new MediaStream(s.getTracks()));
    peers.current.forEach((pc) => pc.getSenders().find((x) => x.track?.kind === 'video')?.replaceTrack(newTrack));
  };
  const stopShare = () => { screenTrack.current?.stop(); screenTrack.current = null; if (camTrack.current) swapVideo(camTrack.current); setSharing(false); };
  const startShare = async () => {
    try {
      const d = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const t = d.getVideoTracks()[0];
      screenTrack.current = t;
      t.onended = stopShare;
      swapVideo(t);
      setSharing(true);
    } catch { /* cancelled */ }
  };
  const endClass = async () => {
    if (!window.confirm('End this class for everyone?')) return;
    try { await api.post(`/classes/${id}/end`); } catch (e) { setError(e.message); }
  };

  /* ----- everyone ----- */
  const drawStrokeOnCanvas = (s) => {
    const c = canvasRef.current;
    if (!c || !s) return;
    const g = c.getContext('2d');
    g.strokeStyle = s.color || '#f47732';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(s.x0 * c.width, s.y0 * c.height);
    g.lineTo(s.x1 * c.width, s.y1 * c.height);
    g.stroke();
  };
  const canvasPt = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const onWbDown = (e) => { drawingRef.current = canvasPt(e); };
  const onWbMove = (e) => {
    if (!drawingRef.current) return;
    const pt = canvasPt(e);
    const stroke = { x0: drawingRef.current.x, y0: drawingRef.current.y, x1: pt.x, y1: pt.y, color: wbColor };
    drawingRef.current = pt;
    drawStrokeOnCanvas(stroke);
    socketRef.current?.emit('wb-draw', stroke);
  };
  const onWbUp = () => { drawingRef.current = null; };

  const send = (e) => { e.preventDefault(); if (text.trim()) { socketRef.current?.emit('chat', { text }); setText(''); } };
  const toggleHand = () => { socketRef.current?.emit('hand', { raised: !hand }); setHand(!hand); };
  const leave = () => { teardown(); setPhase('lobby'); setRole(null); setRemote(null); setLocalPreview(null); setRemoteStudents({}); setChat([]); setPeople([]); setMicOn(true); setCamOn(true); loadClass(); };

  if (loadErr) return <Alert>{loadErr}</Alert>;
  if (!cls) return <Spinner />;
  const when = dateParts(cls.scheduledAt);
  const viewers = people.filter((p) => p.role !== 'host').length;

  /* ---------------- ended ---------------- */
  if (phase === 'ended' || cls.status === 'ended') {
    return (
      <div className="card center" style={{ padding: '3rem 1rem' }}>
        <div className="empty-icon">🎓</div>
        <h2>This class has ended</h2>
        <p className="muted">{cls.title}</p>
        <Link className="btn" to={back}>Back to live classes</Link>
      </div>
    );
  }

  /* ---------------- lobby ---------------- */
  if (phase === 'lobby') {
    const live = cls.status === 'live';
    return (
      <>
        <PageHeader title={cls.title} subtitle={`${when.day} ${when.mon}, ${when.time} · ${cls.host?.name || 'Teacher'}${cls.course ? ' · ' + cls.course.title : ''}`}>
          <Link className="btn btn-outline" to={back}>← All classes</Link>
        </PageHeader>
        <Alert onClose={() => setError('')}>{error}</Alert>
        <Alert type="info">{notice}</Alert>
        <div className="card lobby">
          {isHost ? <video ref={previewRef} autoPlay muted playsInline /> : (
            <div className="stage" style={{ aspectRatio: '16/9' }}><div className="overlay"><div style={{ fontSize: '3rem' }}>{live ? '🎥' : '⏳'}</div><h3 style={{ color: '#fff' }}>{live ? 'The class is live!' : 'Waiting for the teacher'}</h3><p style={{ color: '#d6d3d1', margin: 0 }}>{live ? 'Press Join to enter the classroom.' : 'This page checks automatically. You can join the moment it starts.'}</p></div></div>
          )}
          <div>
            <h3>{isHost ? 'Ready to teach?' : 'Join the class'}</h3>
            <p className="muted">{isHost ? 'Check your camera preview, then press Go live. Students will be able to join straight away. Use Chrome, Edge or Firefox for the best result.' : 'Allow camera and microphone when your browser asks. Your teacher can see and hear you when you switch them on; you can still join in listen-only mode.'}</p>
            {cls.description && <p>{cls.description}</p>}
            <button className="btn btn-lg" disabled={busy || (!isHost && !live)} onClick={enter}>{busy ? 'Connecting…' : isHost ? '🔴 Go live' : 'Join class →'}</button>
          </div>
        </div>
      </>
    );
  }

  /* ---------------- live room ---------------- */
  const hostView = role === 'host';
  return (
    <>
      <PageHeader title={cls.title} subtitle={hostView ? 'You are live. Students can see and hear you.' : `Teacher: ${cls.host?.name || ''}`}>
        <button className="btn btn-outline" onClick={leave}>Leave</button>
      </PageHeader>
      <Alert onClose={() => setError('')}>{error}</Alert>
      <Alert type="info">{notice}</Alert>
      <div className="room">
        <div>
          <div className="stage" ref={stageRef}>
            <video ref={videoRef} autoPlay playsInline muted={hostView} style={{ display: hostView || remote ? 'block' : 'none', transform: hostView && !sharing ? 'scaleX(-1)' : 'none' }} />
            <div className="tl">
              <span className="badge badge-live">● LIVE</span>
              <span className="badge">👥 {viewers + 1} participants</span>
              {hostView && sharing && <span className="badge badge-green">🖥 Sharing screen</span>}
            </div>
            {!hostView && !remote && (
              <div className="overlay">
                <div className="spinner" style={{ margin: '0 auto 1rem', borderColor: 'rgba(255,255,255,.2)', borderTopColor: '#f97316' }} />
                <h3 style={{ color: '#fff' }}>{hostOnline ? 'Connecting to the teacher…' : 'The teacher has stepped away'}</h3>
                <p style={{ color: '#d6d3d1', margin: 0 }}>{hostOnline ? (conn === 'failed' ? 'Connection failed. Try Leave and Join again.' : 'This takes a few seconds.') : 'Please wait, they will be back shortly.'}</p>
              </div>
            )}
            {needUnmute && <button className="btn br" onClick={() => { videoRef.current.muted = false; setNeedUnmute(false); }}>🔇 Tap to unmute</button>}
          </div>
          {hostView && Object.keys(remoteStudents).length > 0 && <div className="participant-videos">
            {Object.entries(remoteStudents).map(([sid, stream]) => <MediaTile key={sid} stream={stream} name={people.find((p) => p.id === sid)?.name || 'Student'} />)}
          </div>}
          {!hostView && localPreview && <div className="self-preview-wrap"><MediaTile stream={localPreview} name={user.name} muted self /></div>}
          <div className="controls">
            <button className={`ctl ${micOn ? '' : 'off'}`} onClick={toggleMic} disabled={!localPreview?.getAudioTracks().length}>{micOn ? '🎙 Mic on' : '🔇 Mic off'}</button>
            <button className={`ctl ${camOn ? '' : 'off'}`} onClick={toggleCam} disabled={!camTrack.current || (hostView && sharing)}>{camOn ? '📷 Camera on' : '🚫 Camera off'}</button>
            <button className={`ctl ${wbOpen ? 'on' : ''}`} onClick={() => setWbOpen((v) => !v)}>✏️ {wbOpen ? 'Hide whiteboard' : 'Whiteboard'}</button>
            {hostView ? <>
              <button className={`ctl ${sharing ? 'on' : ''}`} onClick={sharing ? stopShare : startShare}>🖥 {sharing ? 'Stop sharing' : 'Share screen'}</button>
              <button className="ctl end" onClick={endClass}>■ End class</button>
            </> : <>
              <button className={`ctl ${hand ? 'on' : ''}`} onClick={toggleHand}>✋ {hand ? 'Lower hand' : 'Raise hand'}</button>
              <button className="ctl" onClick={() => { const v = videoRef.current; if (v) { v.muted = !v.muted; setNeedUnmute(false); } }}>🔊 Sound</button>
              <button className="ctl" onClick={() => stageRef.current?.requestFullscreen?.()}>⛶ Full screen</button>
            </>}
          </div>
          {wbOpen && (
            <div className="card" style={{ marginTop: '.9rem' }}>
              <div className="card-head" style={{ marginBottom: '.6rem' }}>
                <h4 style={{ margin: 0 }}>Collaborative Whiteboard</h4>
                <div className="actions" style={{ alignItems: 'center' }}>
                  {['#f47732', '#17243A', '#16a37a', '#dc2626'].map((col) => (
                    <button key={col} type="button" onClick={() => setWbColor(col)} style={{ width: 22, height: 22, borderRadius: '50%', background: col, border: wbColor === col ? '3px solid var(--ink)' : '1px solid var(--line)', cursor: 'pointer' }} aria-label={`Color ${col}`} />
                  ))}
                  {hostView && <button type="button" className="btn btn-sm btn-outline" onClick={() => socketRef.current?.emit('wb-clear')}>Clear</button>}
                </div>
              </div>
              <canvas ref={canvasRef} width={800} height={360} onMouseDown={onWbDown} onMouseMove={onWbMove} onMouseUp={onWbUp} onMouseLeave={onWbUp} style={{ width: '100%', height: 260, background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 12, cursor: 'crosshair', touchAction: 'none' }} />
            </div>
          )}
        </div>

        <div className="card room-side">
          <div className="tabs">
            <button className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}>💬 Chat</button>
            <button className={tab === 'people' ? 'active' : ''} onClick={() => setTab('people')}>👥 People ({people.length}){people.some((p) => p.hand) ? ' ✋' : ''}</button>
          </div>
          {tab === 'chat' ? (
            <>
              <div className="chat-log" ref={logRef}>
                {chat.length === 0 && <p className="muted center" style={{ margin: 'auto' }}>No messages yet. Say hello! 👋</p>}
                {chat.map((m) => (
                  <div key={m.id} className={`msg ${m.name === user.name ? 'me' : ''}`}>
                    <b>{m.name}{m.role === 'host' && <span className="badge">Teacher</span>}{m.role === 'staff' && <span className="badge badge-grey">Staff</span>}</b>
                    {m.text}
                  </div>
                ))}
              </div>
              <form className="chat-form" onSubmit={send}>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…" maxLength={500} />
                <button className="btn btn-sm">Send</button>
              </form>
            </>
          ) : (
            <div className="people">
              {[...people].sort((a, b) => (b.role === 'host') - (a.role === 'host') || b.hand - a.hand).map((p) => (
                <div className="person" key={p.id}>
                  <div className="avatar">{p.name.charAt(0).toUpperCase()}</div>
                  <span>{p.name}</span>
                  {p.role === 'host' && <span className="badge">Teacher</span>}
                  {p.role === 'staff' && <span className="badge badge-grey">Staff</span>}
                  {p.hand && <span className="hand" title="Hand raised">✋</span>}
                  {hostView && p.role !== 'host' && (
                    <div className="actions" style={{ marginLeft: 'auto' }}>
                      {p.hand && <button type="button" className="btn btn-sm btn-outline" onClick={() => socketRef.current?.emit('lower-hand', { targetId: p.id })}>Lower</button>}
                      <button type="button" className="btn btn-sm btn-danger" onClick={() => window.confirm(`Remove ${p.name}?`) && socketRef.current?.emit('kick-member', { targetId: p.id })}>Remove</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
