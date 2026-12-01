import { useState } from 'react';
import { ArrowLeft, ArrowRight, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { Field, Input, OtpInput, SubmitButton } from '../components/ui/Form';
import { Avatar } from '../components/ui/Misc';
import { useToast } from '../components/ui/Toast';
import { MynagesMark } from '../components/Logo';
import { getDb, setDb, useDb } from '../lib/store';
import { ROLE_LABEL, signIn } from '../lib/session';
import { audited } from '../lib/actions';
import { DEMO_OTP, sleep } from '../lib/utils';

export const DEMO_MFA = '246810';

/** Separate admin sign-in: email OTP, then mandatory MFA (PRD §17.4, platform_admins). */
export function LoginPage() {
  const db = useDb();
  const toast = useToast();
  const [step, setStep] = useState<'email' | 'otp' | 'mfa' | 'enrol'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string>();
  const [loading, setLoading] = useState(false);
  const admin = () => getDb().admins.find((a) => a.email.toLowerCase() === email.trim().toLowerCase());

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setErr(email.trim() ? 'Enter a valid work email, e.g. name@mynages.com' : 'Enter your work email'); return; }
    if (!email.trim().toLowerCase().endsWith('@mynages.com')) { setErr('Only @mynages.com accounts can sign in to the admin console'); return; }
    setLoading(true); await sleep(600); setLoading(false);
    setErr(undefined); setCode(''); setStep('otp');
    toast({ type: 'info', title: 'If this admin exists, an OTP was emailed', message: `Demo OTP: ${DEMO_OTP}` });
  };
  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length < 6) { setErr('Enter the 6-digit code'); return; }
    setLoading(true); await sleep(500); setLoading(false);
    const a = admin();
    if (code !== DEMO_OTP || !a || a.status !== 'active') { setErr('That code didn’t work for this email.'); return; }
    setErr(undefined); setCode(''); setStep(a.mfa ? 'mfa' : 'enrol');
  };
  const verifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code !== DEMO_MFA) { setErr('Wrong authenticator code. Codes change every 30 seconds.'); return; }
    setLoading(true); await sleep(400); setLoading(false);
    const a = admin()!;
    setDb((d) => audited({ ...d, admins: d.admins.map((x) => (x.id === a.id ? { ...x, mfa: true, lastLoginAt: new Date().toISOString() } : x)) }, step === 'enrol' ? 'enrolled MFA and signed in' : 'signed in', 'Session', a.email));
    signIn(a.id);
    toast({ type: 'success', title: `Welcome, ${a.name.split(' ')[0]}` });
  };

  return (
    <div className="auth">
      <div className="auth-side">
        <div className="row" style={{ gap: 12 }}><MynagesMark size={44} light /><div><b style={{ fontSize: '1.15rem' }}>Mynages</b><div className="xs" style={{ opacity: 0.75 }}>admin.mynages.com</div></div></div>
        <div className="stack">
          <span className="badge tone-warning" style={{ justifySelf: 'start' }}><Lock size={12} /> Internal team only</span>
          <h1>Admin Console</h1>
          <p>Tenants, sign-ups, support, catalogues, plans and billing for every Mynages family and company — in one place.</p>
        </div>
        <div className="xs" style={{ opacity: 0.8 }}>One platform. Everything managed. · Every action is audited.</div>
      </div>
      <div className="auth-main">
        <div className="auth-card">
          {step === 'email' && (
            <form className="stack" onSubmit={send} noValidate>
              <div><h2 style={{ fontSize: '1.4rem' }}>Sign in</h2><p className="muted small">Use your @mynages.com email. We’ll email a one-time code, then ask for your authenticator code.</p></div>
              <Field label="Work email" htmlFor="ad-email" error={err}><Input id="ad-email" autoFocus maxLength={80} inputMode="email" autoCapitalize="off" value={email} invalid={!!err} placeholder="you@mynages.com" onChange={(e) => { setEmail(e.target.value); setErr(undefined); }} /></Field>
              <SubmitButton loading={loading} className="btn-block">Email me a code <ArrowRight size={16} /></SubmitButton>
            </form>
          )}
          {step === 'otp' && (
            <form className="stack" onSubmit={verifyOtp} noValidate>
              <button type="button" className="link-btn small" onClick={() => { setStep('email'); setErr(undefined); }}><ArrowLeft size={14} /> Change email</button>
              <div><h2 style={{ fontSize: '1.4rem' }}>Check your email</h2><p className="muted small">Code sent to {email}. <span className="badge tone-warning">Demo: {DEMO_OTP}</span></p></div>
              <Field error={err}><OtpInput value={code} onChange={(v) => { setCode(v); setErr(undefined); }} error={!!err} autoFocus /></Field>
              <SubmitButton loading={loading} className="btn-block">Continue</SubmitButton>
            </form>
          )}
          {(step === 'mfa' || step === 'enrol') && (
            <form className="stack" onSubmit={verifyMfa} noValidate>
              <div className="row" style={{ gap: 10 }}><span className="icon-tile"><ShieldCheck size={20} /></span><div><h2 style={{ fontSize: '1.3rem' }}>{step === 'enrol' ? 'Set up two-step verification' : 'Two-step verification'}</h2><p className="muted small">{step === 'enrol' ? 'MFA is mandatory. Scan the setup key in Google / Microsoft Authenticator, then enter the code.' : 'Enter the 6-digit code from your authenticator app.'}</p></div></div>
              {step === 'enrol' && <div className="card card-pad small"><Smartphone size={14} style={{ display: 'inline', verticalAlign: -2 }} /> Setup key: <code>MYNG ADMN 7Q4K 2XPL</code></div>}
              <p className="xs"><span className="badge tone-warning">Demo authenticator code: {DEMO_MFA}</span></p>
              <Field error={err}><OtpInput value={code} onChange={(v) => { setCode(v); setErr(undefined); }} error={!!err} autoFocus /></Field>
              <SubmitButton loading={loading} className="btn-block">Verify and sign in</SubmitButton>
            </form>
          )}
          <div className="card card-pad stack-sm">
            <div className="row between"><b className="small">Demo admins</b><span className="xs muted">click to fill</span></div>
            <div className="demo-accounts">
              {db.admins.filter((a) => a.status === 'active').map((a) => (
                <button key={a.id} type="button" className="demo-user" onClick={() => { setEmail(a.email); setStep('email'); setErr(undefined); }}>
                  <Avatar name={a.name} size="sm" /><span className="grow" style={{ textAlign: 'left' }}><b className="small">{a.name}</b><em className="xs muted">{ROLE_LABEL[a.role]}{a.mfa ? '' : ' · MFA not set up yet'}</em></span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
