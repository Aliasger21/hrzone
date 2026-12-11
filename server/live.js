// Real time layer for virtual classes: WebRTC signalling, chat, raise hand, participants.
// Video/audio flows directly browser to browser (host -> each student). This server only
// passes the connection messages, so it stays light.
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const User = require('./models/User');
const LiveClass = require('./models/LiveClass');
const { permissionsOf } = require('./middleware/auth');
const { hasCourseAccess } = require('./utils/courseAccess');

function iceServers() {
  const list = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  if (process.env.TURN_URL) list.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USERNAME, credential: process.env.TURN_PASSWORD });
  return list;
}

function initLive(server, origins) {
  const io = new Server(server, { cors: { origin: origins.length ? origins : true } });
  const rooms = new Map(); // classId -> { host, members: Map, chat: [] }
  const roomName = (id) => `class:${id}`;

  io.use(async (socket, next) => {
    try {
      const decoded = jwt.verify(socket.handshake.auth?.token || '', process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).populate('staffRole');
      if (!user || !user.active) return next(new Error('unauthorised'));
      socket.data.user = user;
      next();
    } catch {
      next(new Error('unauthorised'));
    }
  });

  const publicList = (room) => [...room.members.entries()].map(([id, m]) => ({ id, name: m.name, role: m.role, hand: m.hand }));
  const pushPeople = (classId, room) => io.to(roomName(classId)).emit('participants', publicList(room));

  function leave(socket) {
    const classId = socket.data.classId;
    const room = classId && rooms.get(classId);
    if (!room) return;
    const me = room.members.get(socket.id);
    room.members.delete(socket.id);
    socket.leave(roomName(classId));
    socket.data.classId = null;
    if (me?.role === 'host') {
      room.host = null;
      io.to(roomName(classId)).emit('host-left');
    } else if (room.host) {
      io.to(room.host).emit('viewer-left', { id: socket.id });
    }
    if (room.members.size === 0) rooms.delete(classId);
    else pushPeople(classId, room);
  }

  io.on('connection', (socket) => {
    socket.on('join', async ({ classId } = {}, cb = () => {}) => {
      try {
        const user = socket.data.user;
        const cls = await LiveClass.findById(classId);
        if (!cls) return cb({ error: 'Class not found' });
        if (cls.status !== 'live') return cb({ error: cls.status === 'ended' ? 'This class has ended.' : 'The teacher has not started this class yet.' });

        const perms = permissionsOf(user);
        const isHost = String(cls.host) === String(user._id);
        const isStudent = user.role === 'student';
        if (isStudent) {
          const allowed = !cls.course || await hasCourseAccess(user, cls.course);
          if (!allowed) return cb({ error: 'You need verified enrolment in this course to join the live class.' });
        } else if (!isHost && user.role !== 'superadmin' && !perms.includes('classes.host')) {
          return cb({ error: 'Your role cannot join live classes.' });
        }

        leave(socket); // in case of a quick re-join from the same socket
        const id = String(cls._id);
        const room = rooms.get(id) || { host: null, members: new Map(), chat: [], strokes: [] };
        rooms.set(id, room);
        const canAssumeHost = isHost || (user.role === 'superadmin' && !room.host);
        const role = canAssumeHost ? 'host' : isStudent ? 'student' : 'staff';
        if (role === 'host' && room.host && room.host !== socket.id) {
          io.to(room.host).emit('replaced'); // host opened the class in a second tab
          room.members.delete(room.host);
        }
        room.members.set(socket.id, { name: user.name, role, hand: false, userId: String(user._id) });
        socket.join(roomName(id));
        socket.data.classId = id;

        if (isStudent) {
          LiveClass.updateOne({ _id: id, 'attendees.user': { $ne: user._id } }, { $push: { attendees: { user: user._id, name: user.name, joinedAt: new Date() } } }).catch(() => {});
        }

        if (role === 'host') {
          room.host = socket.id;
          // Offer the stream to everyone already waiting.
          for (const [sid, m] of room.members) if (m.role !== 'host') socket.emit('viewer-joined', { id: sid, name: m.name });
        } else if (room.host) {
          io.to(room.host).emit('viewer-joined', { id: socket.id, name: user.name });
        }

        cb({ ok: true, role, selfId: socket.id, hostOnline: !!room.host, chat: room.chat, people: publicList(room), strokes: room.strokes || [], iceServers: iceServers() });
        pushPeople(id, room);
      } catch (e) {
        console.error('live join', e.message);
        cb({ error: 'Could not join the class.' });
      }
    });

    // WebRTC offer / answer / ICE candidates, relayed only inside the same class.
    socket.on('signal', ({ to, data } = {}) => {
      const classId = socket.data.classId;
      const room = classId && rooms.get(classId);
      if (!room || !room.members.has(to) || !data) return;
      io.to(to).emit('signal', { from: socket.id, data });
    });

    socket.on('chat', ({ text } = {}) => {
      const classId = socket.data.classId;
      const room = classId && rooms.get(classId);
      const me = room?.members.get(socket.id);
      const msg = String(text || '').trim().slice(0, 500);
      if (!me || !msg) return;
      const entry = { id: Date.now() + Math.random().toString(36).slice(2, 7), name: me.name, role: me.role, text: msg, at: Date.now() };
      room.chat.push(entry);
      if (room.chat.length > 100) room.chat.shift();
      io.to(roomName(classId)).emit('chat', entry);
    });

    socket.on('hand', ({ raised } = {}) => {
      const classId = socket.data.classId;
      const room = classId && rooms.get(classId);
      const me = room?.members.get(socket.id);
      if (!me || me.role === 'host') return;
      me.hand = !!raised;
      pushPeople(classId, room);
    });

    socket.on('lower-hand', ({ targetId } = {}) => {
      const classId = socket.data.classId;
      const room = classId && rooms.get(classId);
      const me = room?.members.get(socket.id);
      if (!me || me.role !== 'host') return;
      const target = room.members.get(targetId);
      if (target) { target.hand = false; pushPeople(classId, room); }
    });

    socket.on('kick-member', ({ targetId } = {}) => {
      const classId = socket.data.classId;
      const room = classId && rooms.get(classId);
      const me = room?.members.get(socket.id);
      if (!me || me.role !== 'host' || !room.members.has(targetId) || targetId === socket.id) return;
      io.to(targetId).emit('kicked');
    });

    socket.on('wb-draw', (stroke) => {
      const classId = socket.data.classId;
      const room = classId && rooms.get(classId);
      const me = room?.members.get(socket.id);
      if (!me || !stroke || typeof stroke !== 'object') return;
      room.strokes = room.strokes || [];
      room.strokes.push(stroke);
      if (room.strokes.length > 400) room.strokes.shift();
      socket.to(roomName(classId)).emit('wb-draw', stroke);
    });

    socket.on('wb-clear', () => {
      const classId = socket.data.classId;
      const room = classId && rooms.get(classId);
      const me = room?.members.get(socket.id);
      if (!me || me.role !== 'host') return;
      room.strokes = [];
      io.to(roomName(classId)).emit('wb-clear');
    });

    socket.on('leave', () => leave(socket));
    socket.on('disconnect', () => leave(socket));
  });

  return {
    io,
    closeRoom(classId) {
      io.to(roomName(classId)).emit('class-ended');
      rooms.delete(classId);
    },
  };
}

module.exports = { initLive };
