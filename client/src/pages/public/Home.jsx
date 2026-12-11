import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert } from '../../components/ui.jsx';
import { Logo } from '../../components/Layouts.jsx';
import { useAuth } from '../../AuthContext.jsx';
import { Reveal, CountUp, CodeTyper, highlightCpp } from '../../components/fx.jsx';

const TECH = ['C++', 'C', 'JavaScript', 'MySQL', 'React', 'Python', 'Scratch', 'MS Office', 'SQL', 'Data Structures', 'File Handling', 'Cyber Safety', 'Logic Building', 'Board Exam Practice'];

const FEATURES = [
  { icon: '💻', title: 'Virtual Coding Lab', text: 'Write and run C, C++, JavaScript, MySQL and React right in the browser, no setup needed.', isNew: true },
  { icon: '🎥', title: 'Live Virtual Classes', text: 'Join live video classes with screen sharing, chat and a raise hand button.', isNew: true },
  { icon: '🗓️', title: 'Smart Attendance', text: 'Teachers with the right role mark attendance. Students see their record any time.' },
  { icon: '🧭', title: 'Course Roadmap', text: 'Every course is broken into modules and topics, ticked off as you learn them.' },
  { icon: '📝', title: 'Progress Based Tests', text: 'Timed, auto graded tests that unlock as your progress grows.' },
  { icon: '🛡️', title: 'Role Based Control', text: 'The Super Admin designs custom staff roles. Nobody gets access by default.' },
];

const LAB_DEMO = [
  '#include <iostream>',
  'int main() {',
  '  int marks[3] = {80, 90, 88};',
  '  double sum = 0;',
  '  for (int i = 0; i < 3; i++) sum += marks[i];',
  '  std::cout << "Average marks: " << sum / 3;',
  '}',
];

// Pulls the two words in orange out of the hero title: the last two words are highlighted.
function HeroTitle({ text }) {
  const words = String(text || '').split(' ');
  if (words.length < 4) return <>{text}</>;
  const head = words.slice(0, -2).join(' ');
  const tail = words.slice(-2).join(' ');
  return (
    <>
      {head} <em>{tail}</em>
    </>
  );
}

export default function Home() {
  const { user } = useAuth();
  const site = useLoad(() => api.get('/site'), []);
  const courses = useLoad(() => api.get('/courses'), []);

  if (site.loading) return <Spinner />;
  if (site.error) return <div className="container" style={{ padding: '3rem 0' }}><Alert>{site.error}</Alert></div>;

  const { settings: s, stats } = site.data;
  const dash = user ? (user.role === 'student' ? '/student' : '/panel') : null;

  return (
    <div id="top">
      {s.announcement && <div className="announce">📢 {s.announcement}</div>}

      <section className="hero">
        <div className="hero-bg" />
        <div className="blob b1" /><div className="blob b2" />
        <span className="sym" style={{ top: '14%', left: '4%', fontSize: '2.6rem' }}>{'{ }'}</span>
        <span className="sym" style={{ top: '62%', left: '46%', fontSize: '2rem', animationDelay: '-2s' }}>{'</>'}</span>
        <span className="sym" style={{ top: '10%', left: '48%', fontSize: '2.2rem', animationDelay: '-4s' }}>{'#'}</span>
        <div className="container hero-grid">
          <div>
            <div className="hero-tag"><b>NEW</b> Virtual Coding Lab and Live Classes</div>
            <h1><HeroTitle text={s.heroTitle} /></h1>
            <p className="lead">{s.heroSubtitle}</p>
            <div className="hero-cta">
              {dash ? (
                <Link className="btn btn-lg" to={dash}>Go to my dashboard →</Link>
              ) : (
                <>
                  <Link className="btn btn-lg" to="/register">Join HR Zone →</Link>
                  <Link className="btn btn-lg btn-outline" to="/login">Student Login</Link>
                </>
              )}
            </div>
            <div className="chip-row">
              <span className="chip">⚡ Code in your browser</span>
              <span className="chip">🎥 Live online classes</span>
              <span className="chip">📈 Progress based tests</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="floating f1">⚡ Compile in seconds</div>
            <CodeTyper />
            <div className="floating f2">🎥 Live class in progress</div>
            <div className="floating f3">🏆 Level up</div>
          </div>
        </div>
      </section>

      <section className="stats-strip">
        <div className="container">
          <Reveal className="grid">
            <div className="stat"><div className="num"><CountUp value={stats.courseCount} /></div><div className="lbl">Courses on offer</div></div>
            <div className="stat"><div className="num"><CountUp value={stats.studentCount} /></div><div className="lbl">Students learning</div></div>
            <div className="stat"><div className="num"><CountUp value={stats.teacherCount} /></div><div className="lbl">Dedicated staff</div></div>
            <div className="stat"><div className="num sm">CBSE · ICSE · State</div><div className="lbl">Boards covered</div></div>
          </Reveal>
        </div>
      </section>

      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[...TECH, ...TECH].map((t, i) => <span className="marquee-item" key={i}>{t}</span>)}
        </div>
      </div>

      <section className="block" id="platform">
        <div className="container">
          <Reveal className="section-title">
            <span className="eyebrow">The HR Zone platform</span>
            <h2>A coding institute that runs like a <em>tech campus</em></h2>
            <p className="muted">Everything a student needs to learn, practise and prove their skills, in one place.</p>
          </Reveal>
          <div className="grid grid-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 90} className={`card feature ${f.isNew ? 'tag-new' : ''}`}>
                <div className="ico">{f.icon}</div>
                <h3>{f.title}</h3>
                <p className="muted">{f.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="block tint" id="lab">
        <div className="container split">
          <Reveal>
            <span className="eyebrow chip" style={{ marginBottom: '.8rem' }}>💻 Virtual Lab</span>
            <h2 style={{ fontSize: 'clamp(1.6rem,3vw,2.2rem)', fontWeight: 800 }}>Write, compile and run <span className="grad-text">code in the browser</span></h2>
            <p className="muted" style={{ fontSize: '1rem' }}>No installation, no setup. Students open the lab, type their program and see the output instantly, just like a real IDE.</p>
            <ul className="tick-list">
              <li>Code editor with syntax colouring and line numbers</li>
              <li>Real g++ compiler with clear error messages you can click to jump to the line</li>
              <li>Type test input for programs that use <code>cin</code></li>
              <li>Ready made starter programs and a personal library to save your work</li>
            </ul>
            <Link className="btn" to={user ? (user.role === 'student' ? '/student/lab' : '/panel/lab') : '/register'}>{user ? 'Open the lab →' : 'Start coding →'}</Link>
          </Reveal>
          <Reveal className="showcase-art" delay={120}>
            <div className="glow" />
            <div className="term">
              <div className="term-bar"><i /><i /><i /><span>marks.cpp</span><b className="run-pill">▶ Run</b></div>
              <pre className="term-code">
                {LAB_DEMO.map((l, i) => <div key={i}><em className="ln">{i + 1}</em>{highlightCpp(l)}</div>)}
              </pre>
              <div className="term-out on"><span className="term-label">Output</span><div>Average marks: 86</div><div style={{ color: '#78716c' }}>Compiled and ran in 0.4s</div></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="block" id="live">
        <div className="container split flip">
          <Reveal>
            <span className="eyebrow chip" style={{ marginBottom: '.8rem' }}>🎥 Virtual Classroom</span>
            <h2 style={{ fontSize: 'clamp(1.6rem,3vw,2.2rem)', fontWeight: 800 }}>Join your teacher in a <span className="grad-text">live online class</span></h2>
            <p className="muted" style={{ fontSize: '1rem' }}>Teachers go live from the staff panel. Students join with one click from their dashboard.</p>
            <ul className="tick-list">
              <li>Live video and audio from the teacher, with screen sharing for code walkthroughs</li>
              <li>Class chat and a raise hand button, so no doubt goes unasked</li>
              <li>Only students enrolled in the course can join</li>
              <li>Join list recorded for every class</li>
            </ul>
            <Link className="btn" to={user ? (user.role === 'student' ? '/student/live' : '/panel/live') : '/register'}>{user ? 'See live classes →' : 'Join a class →'}</Link>
          </Reveal>
          <Reveal className="showcase-art" delay={120}>
            <div className="glow" />
            <div className="mock-class">
              <div className="mc-top"><span className="badge badge-live">● LIVE</span> Python Loops - Class 9</div>
              <div className="mc-main">
                <div className="mc-stage">
                  <div className="screen">{'for i in range(3):'}<br />{'    print("HR Zone")'}<br /><span style={{ color: '#4ade80' }}>HR Zone ×3</span></div>
                  <span className="avatar-pill">🎙 Teacher</span>
                </div>
                <div className="mc-chat">
                  <div><b>Riya</b> Sir, what is range?</div>
                  <div><b>Teacher</b> Great question!</div>
                  <div><b>Aarav</b> ✋ raised hand</div>
                </div>
              </div>
              <div className="mc-bar"><span>🎙</span><span>📷</span><span>🖥</span><span>💬</span><span className="end">✕</span></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="block" id="courses">
        <div className="container">
          <Reveal className="section-title">
            <span className="eyebrow">Courses</span>
            <h2>Our <em>Courses</em></h2>
            <p className="muted">Choose a course that matches your class and board. Every course has a clear module wise syllabus you can track.</p>
          </Reveal>
          {courses.loading && <Spinner />}
          {courses.error && <Alert>{courses.error}</Alert>}
          {courses.data && courses.data.length === 0 && <p className="center muted">Courses will be announced soon.</p>}
          <div className="grid">
            {(courses.data || []).map((c, ci) => {
              const topics = c.modules.reduce((n, m) => n + m.topics.length, 0);
              return (
                <Reveal className="card course-card" key={c._id} delay={(ci % 4) * 80}>
                  <div className="course-top">
                    <div className="ico">{c.icon}</div>
                    <div>
                      <h3>{c.title}</h3>
                      <small>{c.grades}</small>
                    </div>
                  </div>
                  <div className="course-body">
                    <p className="muted" style={{ margin: 0 }}>{c.description}</p>
                    <div className="course-meta">
                      {c.duration && <span className="badge">⏱ {c.duration}</span>}
                      <span className="badge">📦 {c.modules.length} modules</span>
                      <span className="badge">🎯 {topics} topics</span>
                      {c.fee && <span className="badge badge-green">{c.fee}</span>}
                    </div>
                    {c.schedule && <div className="muted" style={{ fontSize: '.82rem' }}>🕒 {c.schedule}</div>}
                    <Link className="btn btn-outline btn-sm" to={`/courses/${c._id}`}>View full syllabus</Link>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="block tint" id="why">
        <div className="container">
          <Reveal className="section-title">
            <span className="eyebrow">Why us</span>
            <h2>Why <em>HR Zone?</em></h2>
            <p className="muted">Everything a school student and their parents need, in one place.</p>
          </Reveal>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            {s.highlights.map((h, i) => (
              <Reveal className="card feature" key={i} delay={(i % 4) * 80}>
                <div className="ico">{h.icon || '⭐'}</div>
                <h3>{h.title}</h3>
                <p className="muted">{h.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="block">
        <div className="container">
          <Reveal className="section-title">
            <span className="eyebrow">Your journey</span>
            <h2>How it <em>works</em></h2>
          </Reveal>
          <Reveal className="journey">
            <div className="j-step"><div className="j-dot">📝</div><h3>Register</h3><p>Create your student account and pick a course.</p></div>
            <div className="j-step"><div className="j-dot">🎥</div><h3>Attend live classes</h3><p>Join your teacher online and ask doubts in chat.</p></div>
            <div className="j-step"><div className="j-dot">💻</div><h3>Practise in the lab</h3><p>Write and run C, C++, JavaScript, MySQL and React in the Virtual Lab.</p></div>
            <div className="j-step"><div className="j-dot">📈</div><h3>Track progress</h3><p>See every module and topic you have completed.</p></div>
            <div className="j-step"><div className="j-dot">🏆</div><h3>Take tests</h3><p>Tests unlock as you progress and show what you know.</p></div>
          </Reveal>
        </div>
      </section>

      <section className="block tint" id="about">
        <div className="container" style={{ maxWidth: 820 }}>
          <Reveal className="section-title" style={{ marginBottom: '1rem' }}>
            <span className="eyebrow">About</span>
            <h2>About <em>HR Zone</em></h2>
          </Reveal>
          <Reveal as="p" className="center" style={{ fontSize: '1.05rem', color: '#4b5563', whiteSpace: 'pre-line' }}>{s.about}</Reveal>
        </div>
      </section>

      <section className="block" id="contact">
        <div className="container">
          <Reveal className="section-title">
            <span className="eyebrow">Contact</span>
            <h2>Get in <em>touch</em></h2>
          </Reveal>
          <div className="contact-grid">
            <Reveal className="card contact-item"><div className="ico">📞</div><div><strong>Phone</strong><div className="muted">{s.phone}</div></div></Reveal>
            <Reveal className="card contact-item"><div className="ico">✉️</div><div><strong>Email</strong><div className="muted">{s.email}</div></div></Reveal>
            <Reveal className="card contact-item"><div className="ico">📍</div><div><strong>Address</strong><div className="muted">{s.address}</div></div></Reveal>
            <Reveal className="card contact-item"><div className="ico">🕒</div><div><strong>Timings</strong><div className="muted">{s.timings}</div></div></Reveal>
          </div>
          {!user && (
            <div className="cta-band" style={{ marginTop: '2.5rem' }}>
              <h2>Ready to start learning?</h2>
              <p>Create your free student account and join a course today.</p>
              <Link className="btn btn-lg" to="/register">Register now</Link>
            </div>
          )}
        </div>
      </section>

      <footer className="footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <Logo />
              <p style={{ marginTop: '.8rem' }}>Computer classes for school going students of the Indian curriculum.</p>
            </div>
            <div>
              <h4>Explore</h4>
              <div><a href="/#platform">Platform</a></div>
              <div><a href="/#lab">Virtual Lab</a></div>
              <div><a href="/#live">Live classes</a></div>
            </div>
            <div>
              <h4>Quick links</h4>
              <div><Link to="/login">Student Login</Link></div>
              <div><Link to="/register">Register</Link></div>
              <div><Link to="/staff-login">Staff Login</Link></div>
            </div>
            <div>
              <h4>Contact</h4>
              <div>{s.phone}</div>
              <div>{s.email}</div>
              <div>{s.timings}</div>
            </div>
          </div>
          <div className="footer-bottom">© {new Date().getFullYear()} HR Zone. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}
