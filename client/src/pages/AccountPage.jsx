import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { Alert, PageHeader } from '../components/ui.jsx';

const BOARDS = ['CBSE', 'ICSE', 'GSEB (Gujarat Board)', 'Other State Board', 'Other'];
const GRADES = Array.from({ length: 12 }, (_, i) => String(i + 1));

export default function AccountPage() {
  const { user, refresh } = useAuth();
  const [profile, setProfile] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    school: user?.school || '',
    board: user?.board || 'CBSE',
    grade: user?.grade || '6',
    parentName: user?.parentName || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [pwd, setPwd] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');

  const saveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileErr('');
    setProfileMsg('');
    try {
      await api.put('/auth/profile', profile);
      await refresh();
      setProfileMsg('Profile details updated.');
    } catch (err) {
      setProfileErr(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPwdErr('');
    setPwdMsg('');
    if (pwd.newPassword !== pwd.confirm) return setPwdErr('New passwords do not match.');
    setSavingPwd(true);
    try {
      const r = await api.put('/auth/password', {
        currentPassword: pwd.currentPassword,
        newPassword: pwd.newPassword,
      });
      setPwd({ currentPassword: '', newPassword: '', confirm: '' });
      setPwdMsg(r.message || 'Password updated.');
    } catch (err) {
      setPwdErr(err.message);
    } finally {
      setSavingPwd(false);
    }
  };

  const roleLabel =
    user?.role === 'superadmin'
      ? 'Super Admin (Full Clearance)'
      : user?.role === 'staff'
      ? user.staffRole?.name || 'Staff (No role assigned)'
      : 'Student';

  return (
    <>
      <PageHeader title="My Account" subtitle="Manage your profile details, role clearance, and password." />

      <div className="grid-2">
        <div className="card">
          <h3>Profile details</h3>
          <Alert type="success" onClose={() => setProfileMsg('')}>{profileMsg}</Alert>
          <Alert onClose={() => setProfileErr('')}>{profileErr}</Alert>
          <form onSubmit={saveProfile}>
            <div className="field">
              <label>Email</label>
              <input value={user?.email || ''} disabled />
            </div>
            <div className="field">
              <label>Account type</label>
              <input value={roleLabel} disabled />
            </div>
            <div className="field">
              <label>Full name *</label>
              <input required value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
            </div>
            <div className="field">
              <label>Phone number</label>
              <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
            </div>
            {user?.role === 'student' && (
              <>
                <div className="field">
                  <label>Parent / guardian name</label>
                  <input value={profile.parentName} onChange={(e) => setProfile({ ...profile, parentName: e.target.value })} />
                </div>
                <div className="field">
                  <label>School name</label>
                  <input value={profile.school} onChange={(e) => setProfile({ ...profile, school: e.target.value })} />
                </div>
                <div className="row">
                  <div className="field">
                    <label>Board</label>
                    <select value={profile.board} onChange={(e) => setProfile({ ...profile, board: e.target.value })}>
                      {BOARDS.map((b) => <option key={b}>{b}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>Class</label>
                    <select value={profile.grade} onChange={(e) => setProfile({ ...profile, grade: e.target.value })}>
                      {GRADES.map((g) => <option key={g} value={g}>Class {g}</option>)}
                    </select>
                  </div>
                </div>
              </>
            )}
            <button className="btn" disabled={savingProfile}>{savingProfile ? 'Saving...' : 'Save profile'}</button>
          </form>
        </div>

        <div className="card">
          <h3>Change password</h3>
          <Alert type="success" onClose={() => setPwdMsg('')}>{pwdMsg}</Alert>
          <Alert onClose={() => setPwdErr('')}>{pwdErr}</Alert>
          <form onSubmit={savePassword}>
            <div className="field">
              <label>Current password *</label>
              <input type="password" required value={pwd.currentPassword} onChange={(e) => setPwd({ ...pwd, currentPassword: e.target.value })} autoComplete="current-password" />
            </div>
            <div className="field">
              <label>New password * (min 6 characters)</label>
              <input type="password" required minLength={6} value={pwd.newPassword} onChange={(e) => setPwd({ ...pwd, newPassword: e.target.value })} autoComplete="new-password" />
            </div>
            <div className="field">
              <label>Confirm new password *</label>
              <input type="password" required value={pwd.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} autoComplete="new-password" />
            </div>
            <button className="btn" disabled={savingPwd}>{savingPwd ? 'Updating...' : 'Update password'}</button>
          </form>

          {user?.role !== 'student' && (
            <div style={{ marginTop: '1.4rem', borderTop: '1px solid var(--line)', paddingTop: '1rem' }}>
              <h4 style={{ marginBottom: '.5rem' }}>Active permissions</h4>
              <div className="course-meta">
                {(user?.permissions || []).length === 0 ? (
                  <span className="badge badge-grey">No permissions assigned</span>
                ) : (
                  (user.permissions || []).map((p) => <span className="badge" key={p}>{p}</span>)
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
