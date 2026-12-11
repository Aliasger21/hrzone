import { useState } from 'react';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, Modal } from '../../components/ui.jsx';

const blank = { name: '', email: '', password: '', phone: '', staffRole: '' };

export default function StaffPage() {
  const staff = useLoad(() => api.get('/users/staff'), []);
  const roles = useLoad(() => api.get('/roles'), []);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      if (form._id) {
        await api.put(`/users/staff/${form._id}`, {
          name: form.name, phone: form.phone, staffRole: form.staffRole || null, ...(form.password ? { password: form.password } : {}),
        });
      } else {
        await api.post('/users/staff', form);
      }
      setForm(null);
      setMsg('Staff account saved');
      staff.reload();
    } catch (er) {
      setErr(er.message);
    } finally {
      setSaving(false);
    }
  };

  // Changing the role straight from the table.
  const assign = async (s, roleId) => {
    try {
      await api.put(`/users/staff/${s._id}`, { staffRole: roleId || null });
      setMsg(`Role updated for ${s.name}`);
      staff.reload();
    } catch (er) {
      setErr(er.message);
    }
  };

  const toggleActive = async (s) => {
    try {
      await api.put(`/users/staff/${s._id}`, { active: !s.active });
      staff.reload();
    } catch (er) {
      setErr(er.message);
    }
  };

  const remove = async (s) => {
    if (!window.confirm(`Delete the staff account of ${s.name}?`)) return;
    try {
      await api.del(`/users/${s._id}`);
      setMsg('Staff account deleted');
      staff.reload();
    } catch (er) {
      setErr(er.message);
    }
  };

  if ((staff.loading && !staff.data) || roles.loading) return <Spinner />;
  if (staff.error) return <Alert>{staff.error}</Alert>;

  return (
    <>
      <PageHeader title="Staff Accounts" subtitle="Create staff logins and choose their role. A staff member with no role cannot use any tool.">
        <button className="btn" onClick={() => { setErr(''); setForm({ ...blank }); }}>+ Add staff</button>
      </PageHeader>
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{!form && err}</Alert>

      {staff.data.length === 0 ? (
        <div className="card"><Empty icon="👩‍🏫" title="No staff yet">Add a staff account, then assign a role to it.</Empty></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Contact</th><th>Role</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {staff.data.map((s) => (
                <tr key={s._id}>
                  <td><strong>{s.name}</strong><div className="muted" style={{ fontSize: '.78rem' }}>{s.email}</div></td>
                  <td>{s.phone || '—'}</td>
                  <td style={{ minWidth: 200 }}>
                    <select value={s.staffRole?._id || ''} onChange={(e) => assign(s, e.target.value)}>
                      <option value="">— No role (no access) —</option>
                      {(roles.data || []).map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
                    </select>
                  </td>
                  <td><span className={`badge ${s.active ? 'badge-green' : 'badge-red'}`}>{s.active ? 'Active' : 'Inactive'}</span></td>
                  <td>
                    <div className="actions">
                      <button className="btn btn-sm btn-outline" onClick={() => { setErr(''); setForm({ _id: s._id, name: s.name, email: s.email, phone: s.phone || '', staffRole: s.staffRole?._id || '', password: '' }); }}>Edit</button>
                      <button className="btn btn-sm btn-outline" onClick={() => toggleActive(s)}>{s.active ? 'Deactivate' : 'Activate'}</button>
                      <button className="btn btn-sm btn-danger" onClick={() => remove(s)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <Modal title={form._id ? 'Edit staff' : 'Add staff'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <Alert onClose={() => setErr('')}>{err}</Alert>
            <div className="field"><label>Full name *</label><input required value={form.name} onChange={set('name')} /></div>
            <div className="field"><label>Email (used to log in) *</label><input type="email" required disabled={!!form._id} value={form.email} onChange={set('email')} /></div>
            <div className="field"><label>{form._id ? 'New password (leave empty to keep the current one)' : 'Password *'}</label>
              <input type="password" required={!form._id} minLength={6} value={form.password} onChange={set('password')} autoComplete="new-password" />
            </div>
            <div className="field"><label>Phone</label><input value={form.phone} onChange={set('phone')} /></div>
            <div className="field"><label>Role</label>
              <select value={form.staffRole} onChange={set('staffRole')}>
                <option value="">— No role (no access) —</option>
                {(roles.data || []).map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
              </select>
            </div>
            <div style={{ textAlign: 'right' }}><button className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button></div>
          </form>
        </Modal>
      )}
    </>
  );
}
