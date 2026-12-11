import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty } from '../../components/ui.jsx';
import { ClassItem } from '../../components/ClassItem.jsx';

export default function StudentLive() {
  const { data, loading, error, reload } = useLoad(() => api.get('/classes'), []);
  useEffect(() => { const t = setInterval(reload, 15000); return () => clearInterval(t); }, [reload]);

  if (loading && !data) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  const live = data.filter((c) => c.status === 'live');
  const upcoming = data.filter((c) => c.status === 'scheduled');
  const recent = data.filter((c) => c.status === 'ended').reverse();

  return (
    <>
      <PageHeader title="Live Classes" subtitle="Join your teacher in a live online class. This page refreshes by itself." />
      {live.length > 0 && (
        <div className="class-list">
          {live.map((c) => <ClassItem key={c._id} c={c}><Link className="btn" to={`/student/live/${c._id}`}>Join now →</Link></ClassItem>)}
        </div>
      )}
      <div className="card">
        <div className="card-head"><h3>Upcoming classes</h3></div>
        {upcoming.length === 0 ? <Empty icon="🎥" title="No classes scheduled">When a teacher schedules a live class for your course, it will show up here.</Empty> : (
          <div className="class-list">{upcoming.map((c) => <ClassItem key={c._id} c={c}><Link className="btn btn-outline btn-sm" to={`/student/live/${c._id}`}>Open</Link></ClassItem>)}</div>
        )}
      </div>
      {recent.length > 0 && (
        <div className="card">
          <div className="card-head"><h3>Recently ended</h3></div>
          <div className="class-list">{recent.map((c) => <ClassItem key={c._id} c={c} />)}</div>
        </div>
      )}
    </>
  );
}
