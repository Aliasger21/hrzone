import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader } from '../../components/ui.jsx';

export default function SitePage() {
  const { data, loading, error } = useLoad(() => api.get('/site'), []);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (data) setForm(JSON.parse(JSON.stringify(data.settings)));
  }, [data]);

  if (loading || !form) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setHL = (i, patch) => setForm({ ...form, highlights: form.highlights.map((h, hi) => (hi === i ? { ...h, ...patch } : h)) });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      await api.put('/site', form);
      setMsg('Website content updated. Refresh the home page to see it.');
    } catch (er) {
      setErr(er.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Website Content" subtitle="Everything on the public home page can be changed from here. Courses come from the Courses page." />
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{err}</Alert>
      <form onSubmit={save}>
        <div className="card">
          <h3>Top of the page</h3>
          <div className="field"><label>Announcement banner (leave empty to hide)</label><input value={form.announcement || ''} onChange={set('announcement')} placeholder="New batches start from 1st January!" /></div>
          <div className="field"><label>Main headline (the last two words show in orange)</label><input value={form.heroTitle} onChange={set('heroTitle')} /></div>
          <div className="field"><label>Sub headline</label><textarea value={form.heroSubtitle} onChange={set('heroSubtitle')} /></div>
        </div>

        <div className="card">
          <h3>About the institute</h3>
          <div className="field"><textarea style={{ minHeight: 140 }} value={form.about} onChange={set('about')} /></div>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 style={{ margin: 0 }}>Why choose us (highlight cards)</h3>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setForm({ ...form, highlights: [...form.highlights, { icon: '⭐', title: '', text: '' }] })}>+ Add card</button>
          </div>
          {form.highlights.map((h, i) => (
            <div className="editor-box" key={i}>
              <div className="box-head">
                <strong>Card {i + 1}</strong>
                <button type="button" className="btn btn-sm btn-danger" onClick={() => setForm({ ...form, highlights: form.highlights.filter((_, hi) => hi !== i) })}>Remove</button>
              </div>
              <div className="row">
                <div className="field" style={{ maxWidth: 120 }}><label>Icon</label><input value={h.icon || ''} onChange={(e) => setHL(i, { icon: e.target.value })} maxLength={4} /></div>
                <div className="field"><label>Title</label><input value={h.title || ''} onChange={(e) => setHL(i, { title: e.target.value })} /></div>
              </div>
              <div className="field"><label>Text</label><input value={h.text || ''} onChange={(e) => setHL(i, { text: e.target.value })} /></div>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Contact details</h3>
          <div className="row">
            <div className="field"><label>Phone</label><input value={form.phone} onChange={set('phone')} /></div>
            <div className="field"><label>Email</label><input value={form.email} onChange={set('email')} /></div>
            <div className="field"><label>Timings</label><input value={form.timings} onChange={set('timings')} /></div>
          </div>
          <div className="field"><label>Address</label><input value={form.address} onChange={set('address')} /></div>
        </div>

        <div className="card">
          <h3>UPI payment details</h3>
          <p className="muted">These details are shown to students when they pay for a course. Use the institute's official UPI ID only.</p>
          <div className="row">
            <div className="field"><label>Institute UPI ID</label><input value={form.upiId || ''} onChange={set('upiId')} placeholder="hrzone@yourbank" /></div>
            <div className="field"><label>UPI payee name</label><input value={form.upiPayeeName || ''} onChange={set('upiPayeeName')} placeholder="HR Zone" /></div>
          </div>
          <div className="field"><label>Payment instructions for students</label><textarea value={form.upiInstructions || ''} onChange={set('upiInstructions')} placeholder="Pay the exact amount and submit your UTR..." /></div>
          <small className="muted">Payments are not confirmed automatically. A staff member with the payment-review permission must check the bank statement before approving a student's UTR.</small>
        </div>

        <div style={{ textAlign: 'right', marginTop: '1rem' }}>
          <button className="btn btn-lg" disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</button>
        </div>
      </form>
    </>
  );
}
