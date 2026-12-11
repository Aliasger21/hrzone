import { useState } from 'react';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, Modal } from '../../components/ui.jsx';

export default function RolesPage() {
  const roles = useLoad(() => api.get('/roles'), []);
  const perms = useLoad(() => api.get('/roles/permissions'), []);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const labelOf = (key) => perms.data?.find((p) => p.key === key)?.label || key;

  const toggle = (key) => {
    const has = form.permissions.includes(key);
    setForm({ ...form, permissions: has ? form.permissions.filter((k) => k !== key) : [...form.permissions, key] });
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      if (form._id) await api.put(`/roles/${form._id}`, form);
      else await api.post('/roles', form);
      setForm(null);
      setMsg('Role saved');
      roles.reload();
    } catch (er) {
      setErr(er.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (r) => {
    const warn = r.staffCount ? ` ${r.staffCount} staff member(s) will be left with no role (no access).` : '';
    if (!window.confirm(`Delete the role "${r.name}"?${warn}`)) return;
    try {
      await api.del(`/roles/${r._id}`);
      setMsg('Role deleted');
      roles.reload();
    } catch (er) {
      setErr(er.message);
    }
  };

  if ((roles.loading && !roles.data) || perms.loading) return <Spinner />;
  if (roles.error) return <Alert>{roles.error}</Alert>;

  return (
    <>
      <PageHeader title="Roles & Permissions" subtitle="Design your own roles. Staff only get the access that the role you give them includes. There is no default role.">
        <button className="btn" onClick={() => { setErr(''); setForm({ name: '', description: '', permissions: [] }); }}>+ New role</button>
      </PageHeader>
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{!form && err}</Alert>

      {roles.data.length === 0 ? (
        <div className="card"><Empty icon="🛡️" title="No roles yet">Create a role such as "Attendance Teacher" or "Course Coordinator", then assign it to staff.</Empty></div>
      ) : (
        <div className="grid">
          {roles.data.map((r) => (
            <div className="card" key={r._id}>
              <div className="card-head" style={{ marginBottom: '.3rem' }}>
                <h3 style={{ margin: 0 }}>{r.name}</h3>
                <span className="badge">{r.staffCount} staff</span>
              </div>
              {r.description && <p className="muted">{r.description}</p>}
              <div className="course-meta" style={{ marginBottom: '1rem' }}>
                {r.permissions.length === 0 && <span className="badge badge-grey">No permissions</span>}
                {r.permissions.map((p) => <span className="badge" key={p}>{labelOf(p)}</span>)}
              </div>
              <div className="actions">
                <button className="btn btn-sm btn-outline" onClick={() => { setErr(''); setForm({ _id: r._id, name: r.name, description: r.description || '', permissions: [...r.permissions] }); }}>Edit</button>
                <button className="btn btn-sm btn-danger" onClick={() => remove(r)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {form && (
        <Modal wide title={form._id ? 'Edit role' : 'New role'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <Alert onClose={() => setErr('')}>{err}</Alert>
            <div className="row">
              <div className="field"><label>Role name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Attendance Teacher" /></div>
              <div className="field"><label>Description</label><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            </div>
            <div className="card-head" style={{ marginBottom: '.5rem' }}>
              <h3 style={{ margin: 0 }}>What can this role do?</h3>
              <div className="actions">
                <button type="button" className="btn btn-sm btn-outline" onClick={() => setForm({ ...form, permissions: perms.data.map((p) => p.key) })}>Select all</button>
                <button type="button" className="btn btn-sm btn-outline" onClick={() => setForm({ ...form, permissions: [] })}>Clear all</button>
              </div>
            </div>
            <div className="perm-grid">
              {perms.data.map((p) => {
                const on = form.permissions.includes(p.key);
                return (
                  <label key={p.key} className={`perm-item ${on ? 'on' : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => toggle(p.key)} />
                    <span><strong>{p.label}</strong><small>{p.description}</small></span>
                  </label>
                );
              })}
            </div>
            <div style={{ textAlign: 'right', marginTop: '1rem' }}>
              <button className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save role'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
