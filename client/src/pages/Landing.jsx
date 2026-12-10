import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, Users, Receipt, Scale, HandCoins, GitMerge, History,
  ShieldCheck, Lock, Sparkles, Plus, Check, Menu, X,
} from 'lucide-react';
import { Logo, Avatar } from '../components/ui.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useToast } from '../components/Toast.jsx';
import { useCountUp, useInView } from '../lib/motion.js';

function Photo({ src, alt, className = '' }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`photo ${failed ? 'photo-fallback' : ''} ${className}`}>
      {!failed && <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />}
    </div>
  );
}

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('[data-reveal]');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('revealed'); io.unobserve(e.target); } });
    }, { threshold: 0.15 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

function Nav() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => {
      setScrolled(window.scrollY > 8);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      document.documentElement.style.setProperty('--scroll', max > 0 ? String(window.scrollY / max) : '0');
    };
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const links = [['#features', 'Features'], ['#how', 'How it works'], ['#math', 'The math'], ['#uses', 'Use cases'], ['#faq', 'FAQ']];
  return (
    <header className={`nav ${scrolled ? 'nav-scrolled' : ''}`}>
      <span className="scroll-progress" aria-hidden="true" />
      <div className="container nav-inner">
        <Link to="/" aria-label="Evenly home"><Logo /></Link>
        <nav className={`nav-links ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
          {links.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        </nav>
        <div className="nav-cta">
          {user ? (
            <Link className="btn btn-dark btn-sm" to="/app">Open app <ArrowRight size={15} /></Link>
          ) : (
            <>
              <Link className="btn btn-text nav-login" to="/login">Log in</Link>
              <Link className="btn btn-dark btn-sm" to="/signup">Get started</Link>
            </>
          )}
          <button className="icon-btn nav-burger" onClick={() => setOpen((o) => !o)} aria-label="Menu">{open ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </div>
    </header>
  );
}

function useDemo() {
  const { demo } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try { await demo(); navigate('/app'); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  return [start, busy];
}

function Hero() {
  const [startDemo, busy] = useDemo();
  return (
    <section className="hero">
      <div className="container hero-grid">
        <div className="hero-copy">
          <span className="eyebrow rise" style={{ '--d': '0ms' }}>For roommates, trips & hostel mates</span>
          <h1 className="display hero-title" aria-label="Split the bill, not the friendship.">
            {[['Split', 'the', 'bill,'], ['not', 'the', 'friendship.']].map((line, li) => (
              <span className="line" key={li} aria-hidden="true">
                {line.map((w, wi) => {
                  const i = li * 3 + wi;
                  const word = <span className="w" style={{ '--i': i }}>{w}</span>;
                  return <span key={w + i}>{li === 1 && wi === 0 ? <em>{word}</em> : word}{wi < line.length - 1 ? ' ' : ''}</span>;
                })}
              </span>
            ))}
          </h1>
          <p className="hero-sub rise" style={{ '--d': '160ms' }}>
            Log shared expenses in seconds. Evenly works out who owes whom, cuts the payments down to the fewest
            possible, and settles up with one tap. Rent, chai runs and road trips included.
          </p>
          <div className="hero-actions rise" style={{ '--d': '240ms' }}>
            <Link to="/signup" className="btn btn-primary btn-lg">Start a group, free <ArrowRight size={18} /></Link>
            <button className="btn btn-ghost btn-lg" onClick={startDemo} disabled={busy}>
              {busy ? <span className="spinner" /> : <Sparkles size={17} />} Try the live demo
            </button>
          </div>
          <ul className="hero-trust rise" style={{ '--d': '320ms' }}>
            <li><Check size={15} /> No ads, no card</li>
            <li><Check size={15} /> Exact to the paisa</li>
            <li><Check size={15} /> PKR, USD, AED & more</li>
          </ul>
        </div>

        <div className="hero-visual rise" style={{ '--d': '200ms' }}>
          <span className="hero-glow" aria-hidden="true" />
          <Photo src="/images/hero-dinner.png" alt="Friends sharing dinner and laughing" className="hero-photo kenburns" />
          <div className="badge-spin" aria-hidden="true">
            <svg viewBox="0 0 120 120">
              <defs><path id="ring" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs>
              <text><textPath href="#ring" textLength="272" lengthAdjust="spacing">SPLIT FAIRLY • SETTLE FAST • STAY FRIENDS •</textPath></text>
            </svg>
            <span className="badge-core">=</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function TrustStrip() {
  const items = [
    [ShieldCheck, 'Integer-exact money math'], [Lock, 'Bcrypt-hashed passwords'], [Scale, 'Balances always sum to zero'],
    [GitMerge, 'Fewest-payments algorithm'], [Users, 'Unlimited groups & members'], [History, 'Full edit history'],
  ];
  return (
    <section className="trust" aria-label="Why people trust Evenly">
      <div className="marquee">
        {[0, 1].map((k) => (
          <div className="marquee-track" key={k} aria-hidden={k === 1}>
            {items.map(([Icon, t]) => <span key={t}><Icon size={16} /> {t}</span>)}
          </div>
        ))}
      </div>
    </section>
  );
}

function spotlight(e) {
  const tile = e.target.closest('.tile');
  if (!tile) return;
  const r = tile.getBoundingClientRect();
  tile.style.setProperty('--mx', `${e.clientX - r.left}px`);
  tile.style.setProperty('--my', `${e.clientY - r.top}px`);
}

function CountTo({ to, from = 0, className }) {
  const [ref, inView] = useInView();
  const v = useCountUp(inView ? to : from, { duration: 1400 });
  return <span ref={ref} className={className}>{Math.round(inView ? v : from)}</span>;
}

function Features() {
  return (
    <section className="section" id="features">
      <div className="container">
        <div className="section-head" data-reveal>
          <span className="eyebrow">Features</span>
          <h2 className="display section-title">Everything a shared wallet needs. <em>Nothing it doesn’t.</em></h2>
          <p className="section-sub">Four building blocks: groups, expenses, balances and settling up. Each one built carefully.</p>
        </div>

        <div className="bento" onMouseMove={spotlight}>
          <article className="tile tile-groups" data-reveal>
            <div className="tile-icon"><Users size={20} /></div>
            <h3>Groups for every circle</h3>
            <p>One for the flat, one for the Hunza trip, one for the hostel mess. Invite with a link; anyone who joins sees the same ledger.</p>
            <div className="mini-groups">
              {[['🏠', 'Flat 4B — G-11', '4 members', '+Rs 12,450', 'pos'], ['🏔️', 'Hunza trip', '3 members', '−Rs 2,100', 'neg'], ['🍲', 'Hostel mess, Block C', '9 members', 'Settled', ''], ['🎂', 'Sara’s birthday', '6 members', '+Rs 1,500', 'pos']].map(([e, n, m, v, c]) => (
                <div className="mini-group" key={n}>
                  <span className="mg-emoji">{e}</span>
                  <div><strong>{n}</strong><span className="subtle">{m}</span></div>
                  <span className={`money ${c}`}>{v}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="tile tile-dark tile-split" data-reveal>
            <div className="tile-icon"><Receipt size={20} /></div>
            <h3>Three ways to split</h3>
            <p>Equal, exact amounts or percentages. Leftover paisa are shared out fairly, so totals always match.</p>
            <div className="split-tabs" aria-hidden="true">
              <span className="on">Equal</span><span>Exact</span><span>Percent</span>
            </div>
            <div className="split-demo">
              <div><span>Rs 100 ÷ 3</span></div>
              <div className="split-pills"><span className="money">33.34</span><span className="money">33.33</span><span className="money">33.33</span></div>
            </div>
          </article>

          <article className="tile tile-balance" data-reveal>
            <div className="tile-icon"><Scale size={20} /></div>
            <h3>Automatic balances</h3>
            <p>Calculated live from every expense and payment, never typed in by hand.</p>
            <div className="mini-bars">
              {[['Ali', 62, 'pos', '+8,240'], ['You', 40, 'pos', '+4,210'], ['Sara', 28, 'neg', '−3,900'], ['Bilal', 60, 'neg', '−8,550']].map(([n, w, c, v]) => (
                <div className="mb-row" key={n}>
                  <span>{n}</span>
                  <span className={`mb-bar ${c}`}><i style={{ width: `${w}%` }} /></span>
                  <span className={`money ${c}`}>{v}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="tile tile-lime tile-settle" data-reveal>
            <div className="tile-icon"><HandCoins size={20} /></div>
            <h3>Settle up in one tap</h3>
            <p>Paid someone back in cash or by bank transfer? Record it and both balances update instantly.</p>
            <div className="settle-mock">
              <Avatar name="Bilal Ahmed" id={6} size={34} />
              <ArrowRight size={16} />
              <Avatar name="You" id={3} size={34} />
              <span className="money">Rs 8,550</span>
              <span className="settled"><Check size={14} /> Settled</span>
            </div>
          </article>

          <article className="tile tile-simplify" data-reveal>
            <div className="tile-icon"><GitMerge size={20} /></div>
            <h3>Fewer payments, same result</h3>
            <p>Debt simplification turns a tangle of IOUs into the shortest list of transfers.</p>
            <div className="simplify">
              <div className="simp-col"><CountTo to={6} from={0} className="simp-n" /><span className="subtle">IOUs</span></div>
              <ArrowRight size={18} className="subtle" />
              <div className="simp-col"><CountTo to={2} from={6} className="simp-n lime-text" /><span className="subtle">payments</span></div>
            </div>
          </article>

          <article className="tile tile-history" data-reveal>
            <div className="tile-icon"><History size={20} /></div>
            <h3>History you can fix</h3>
            <p>Typo in the electricity bill? Edit or delete any expense and every balance recalculates.</p>
            <ul className="mini-history">
              <li><span className="dot" /> Sara added <strong>Groceries</strong> <span className="money subtle">Rs 18,650</span></li>
              <li><span className="dot dot-pay" /> Bilal paid you <span className="money pos">Rs 10,000</span></li>
              <li><span className="dot" /> Ali edited <strong>IESCO bill</strong></li>
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    ['Create a group', 'Name it, pick an emoji and a currency, then share the invite link on WhatsApp.'],
    ['Add expenses as they happen', 'Who paid, how much, and who it’s for. Equal, exact or by percentage. About ten seconds.'],
    ['Settle up when you’re ready', 'Evenly shows the fewest payments that clear everyone. Pay, tap “Settle up”, done.'],
  ];
  return (
    <section className="section section-tight" id="how">
      <div className="container how">
        <div className="section-head left" data-reveal>
          <span className="eyebrow">How it works</span>
          <h2 className="display section-title">Three steps. <em>Zero awkward reminders.</em></h2>
        </div>
        <ol className="steps">
          {steps.map(([t, d], i) => (
            <li key={t} data-reveal style={{ '--d': `${i * 90}ms` }}>
              <span className="step-n display">0{i + 1}</span>
              <h3>{t}</h3>
              <p className="muted">{d}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function MathSection() {
  const [amount, setAmount] = useState('1000');
  const [people, setPeople] = useState(3);
  const shares = useMemo(() => {
    const minor = Math.round((parseFloat(amount) || 0) * 100);
    if (minor <= 0) return [];
    const base = Math.floor(minor / people);
    let rem = minor - base * people;
    return Array.from({ length: people }, () => base + (rem-- > 0 ? 1 : 0));
  }, [amount, people]);
  const total = shares.reduce((a, b) => a + b, 0);
  return (
    <section className="math" id="math">
      <div className="container math-grid">
        <div data-reveal>
          <span className="eyebrow eyebrow-light">Under the hood</span>
          <h2 className="display section-title light">Every paisa, <em>accounted for.</em></h2>
          <p className="math-sub">
            Money is stored as whole paisa, never floating-point, so rounding can’t create or lose a single rupee.
            Your balance is calculated live from the ledger:
          </p>
          <div className="formula mono">
            net = <span className="lime-text">paid</span> − <span>your share</span> + <span>payments sent</span> − <span>payments received</span>
          </div>
          <ul className="math-points">
            <li><Check size={16} /> Positive net: the group owes you. Negative: you owe the group.</li>
            <li><Check size={16} /> Across a group, all nets always add up to exactly zero.</li>
            <li><Check size={16} /> A greedy matcher pairs the biggest debtor with the biggest creditor, so it needs at most n−1 payments.</li>
          </ul>
        </div>

        <div className="calc" data-reveal>
          <div className="calc-head">
            <span className="mono tiny">try it · equal split</span>
            <span className="calc-dot" />
          </div>
          <label className="calc-field">
            <span>Bill amount (Rs)</span>
            <input className="mono" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
          </label>
          <div className="calc-field">
            <span>Split between</span>
            <div className="stepper">
              <button onClick={() => setPeople((p) => Math.max(1, p - 1))} aria-label="Fewer people">−</button>
              <span className="mono">{people} {people === 1 ? 'person' : 'people'}</span>
              <button onClick={() => setPeople((p) => Math.min(12, p + 1))} aria-label="More people">+</button>
            </div>
          </div>
          <div className="calc-shares">
            {shares.map((s, i) => (
              <div key={i} className="calc-share">
                <span className="subtle">Person {i + 1}</span>
                <span className="mono">Rs {(s / 100).toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="calc-total">
            <span>Total of shares</span>
            <span className="mono lime-text">Rs {(total / 100).toFixed(2)} <Check size={14} /></span>
          </div>
        </div>
      </div>
    </section>
  );
}

function UseCases() {
  const cases = [
    ['/images/roommates.png', 'Roommates', 'Rent, IESCO bills, Nayatel and the weekly Metro run, all on one shared tab that’s always up to date.', 'Monthly bills'],
    ['/images/trip.png', 'Trips', 'Fuel, hotels and that one dinner in Karimabad. Settle the whole trip in two transfers when you’re home.', 'Travel'],
    ['/images/hero-dinner.png', 'Hostel mates & friends', 'Mess bills, chai runs, birthday cakes. Small amounts add up, and Evenly keeps count so no one has to.', 'Everyday'],
  ];
  return (
    <section className="section" id="uses">
      <div className="container">
        <div className="section-head" data-reveal>
          <span className="eyebrow">Use cases</span>
          <h2 className="display section-title">Made for the way <em>you</em> actually share.</h2>
        </div>
        <div className="cases">
          {cases.map(([img, t, d, tag], i) => (
            <article className="case" key={t} data-reveal style={{ '--d': `${i * 90}ms` }}>
              <Photo src={img} alt={t} className="case-photo" />
              <div className="case-body">
                <span className="chip">{tag}</span>
                <h3 className="display">{t}</h3>
                <p className="muted">{d}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function FAQ() {
  const qs = [
    ['Is Evenly free?', 'Yes. There are no ads, no premium tier and no card required. Create as many groups as you like.'],
    ['Does Evenly move money?', 'No. You pay each other however you normally do (cash, JazzCash, bank transfer), then tap “Settle up” to record it. Evenly never touches your money.'],
    ['What if someone isn’t in the split?', 'Choose exactly who an expense is for. The payer doesn’t even have to be one of them, so you can cover a friend’s ticket.'],
    ['Can I fix a mistake?', 'Yes. Edit or delete any expense or payment and every balance in the group recalculates from the ledger instantly.'],
    ['How do friends join?', 'Share your group’s invite link. Once they sign up they land straight in the group. If they already have an account, add them by email.'],
  ];
  return (
    <section className="section section-tight" id="faq">
      <div className="container faq-grid">
        <div className="section-head left" data-reveal>
          <span className="eyebrow">FAQ</span>
          <h2 className="display section-title">Questions, <em>answered.</em></h2>
        </div>
        <div className="faq">
          {qs.map(([q, a]) => (
            <details key={q} data-reveal>
              <summary>{q}<Plus size={18} /></summary>
              <p className="muted">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCTA() {
  const [startDemo, busy] = useDemo();
  return (
    <section className="cta-band">
      <div className="container cta-inner" data-reveal>
        <h2 className="display">Your next shared bill is <em>already settled.</em></h2>
        <div className="cta-actions">
          <Link to="/signup" className="btn btn-primary btn-lg">Create your first group <ArrowRight size={18} /></Link>
          <button className="btn btn-ghost-light btn-lg" onClick={startDemo} disabled={busy}>
            {busy ? <span className="spinner" /> : <ArrowUpRight size={18} />} Explore the demo
          </button>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <Logo light />
          <p>Split expenses, not friendships.</p>
        </div>
        <nav>
          <a href="#features">Features</a><a href="#how">How it works</a><a href="#math">The math</a><a href="#faq">FAQ</a>
          <Link to="/login">Log in</Link>
        </nav>
        <span className="tiny">© {new Date().getFullYear()} Evenly. Built with React, Express & PostgreSQL.</span>
      </div>
    </footer>
  );
}

export default function Landing() {
  useReveal();
  return (
    <div className="landing">
      <Nav />
      <main>
        <Hero />
        <TrustStrip />
        <Features />
        <HowItWorks />
        <MathSection />
        <UseCases />
        <FAQ />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
