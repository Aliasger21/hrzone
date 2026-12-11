export const dateParts = (d) => {
  const x = new Date(d);
  return {
    day: x.toLocaleDateString('en-IN', { day: '2-digit' }),
    mon: x.toLocaleDateString('en-IN', { month: 'short' }),
    time: x.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
  };
};

export const toLocalInput = (d) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 16);
};

export function ClassItem({ c, children }) {
  const p = dateParts(c.scheduledAt);
  return (
    <div className={`class-item ${c.status === 'live' ? 'live' : ''}`}>
      <div className="class-date"><b>{p.day}</b><small>{p.mon}</small></div>
      <div className="class-info">
        <h3>{c.title}</h3>
        <div className="muted">
          {p.time} · {c.host?.name || 'Teacher'}{c.course ? ` · ${c.course.icon || ''} ${c.course.title}` : ' · Open to all students'}
        </div>
        {c.description && <div className="muted" style={{ marginTop: '.2rem' }}>{c.description}</div>}
      </div>
      {c.status === 'live' && <span className="badge badge-live">● LIVE</span>}
      {c.status === 'scheduled' && <span className="badge">Scheduled</span>}
      {c.status === 'ended' && <span className="badge badge-grey">Ended</span>}
      <div className="actions">{children}</div>
    </div>
  );
}
