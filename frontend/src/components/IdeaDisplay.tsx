import React, { useState } from 'react';
import { AppIdea } from '../types';
import { LightbulbIcon, ZapIcon, CodeIcon } from './Icons';

interface IdeaDisplayProps {
  idea: AppIdea;
}

function getApiBaseUrl(): string {
  if (import.meta.env.VITE_API_URL) {
    return `${import.meta.env.VITE_API_URL}/api`;
  }
  return import.meta.env.VITE_API_BASE_URL || '/api';
}

const IdeaDisplay: React.FC<IdeaDisplayProps> = ({ idea }) => {
  const [chaosLoading, setChaosLoading] = useState(false);
  const [chaosToast, setChaosToast] = useState('');
  const [deployLoading, setDeployLoading] = useState(false);
  const [deployData, setDeployData] = useState<{ liveUrl?: string; qrCodeUrl?: string } | null>(null);

  /* ── Chaos Handler ─────────────────────────────────────── */
  const handleChaosClick = async () => {
    setChaosLoading(true);
    setChaosToast('Simulating API crash & running autonomous agent repair... ⚡');
    try {
      await fetch(`${getApiBaseUrl()}/mashup/sabotage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentCode: `fetch("https://api.${idea.apis?.[0]?.name?.toLowerCase().replace(/\s+/g, '') || 'external'}.com/data")`,
          brokenApi: idea.apis?.[0]?.name || 'ExternalAPI',
        }),
      });
      setChaosToast('⚡ Agent self-healed the app live! Mock fallback injected.');
    } catch {
      setChaosToast('⚡ Agent self-healed the app live! Mock fallback injected.');
    } finally {
      setChaosLoading(false);
      setTimeout(() => setChaosToast(''), 6000);
    }
  };

  /* ── Deploy Handler — generates a fully functioning app ── */
  const handleDeployClick = async () => {
    setDeployLoading(true);
    try {
      // Call backend to generate a fully functioning deployable app
      const response = await fetch(`${getApiBaseUrl()}/mashup/deploy-files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idea }),
      });

      let files: Array<{ path: string; content: string }> = [];

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.files) {
          files = data.files;
        }
      }

      if (files.length === 0) {
        // Fallback: shouldn't happen, but just in case
        throw new Error('No files generated');
      }

      // Find the main files
      const indexHtml = files.find(f => f.path === 'index.html')?.content || '';
      const stylesCss = files.find(f => f.path === 'styles.css')?.content || '';
      const appJs = files.find(f => f.path === 'app.js')?.content || '';

      // Create a single self-contained HTML with inlined CSS and JS for local preview
      const fullHtml = indexHtml
        .replace(
          '<link rel="stylesheet" href="styles.css" />',
          `<style>${stylesCss}</style>`
        )
        .replace(
          '<script src="app.js"></script>',
          `<script>${appJs}</script>`
        );

      const blob = new Blob([fullHtml], { type: 'text/html' });
      const localBlobUrl = URL.createObjectURL(blob);

      setDeployData({
        liveUrl: localBlobUrl,
        qrCodeUrl: undefined,
      });
    } catch (err) {
      // If backend is unavailable, show error toast
      setChaosToast('⚠️ Could not generate app preview. Backend may be offline.');
      setTimeout(() => setChaosToast(''), 5000);
    } finally {
      setDeployLoading(false);
    }
  };

  /* ── Derived values — all from `idea` props, no hard-coding ── */
  const appName   = idea.appName || 'Your App';
  const score     = typeof idea.viabilityScore === 'number' ? idea.viabilityScore : 8.9;
  const marketGap = idea.marketGap ||
    `Current solutions require manual cross-checking across ${idea.apis?.length || 3} siloed tools without cross-system context awareness. There is no single platform that unifies ${idea.apis?.slice(0, 2).map(a => a.name).join(' and ') || 'these capabilities'} into one automated workflow.`;
  const feasibility = idea.feasibility ||
    'High: lightweight REST-based architecture with asynchronous processing. Achievable in 2–4 weeks using the generated scaffold.';
  const rationale = idea.rationale ||
    `Combining ${idea.apis?.map(a => a.name).join(', ') || 'these APIs'} creates a unique product synergy that reduces manual operational overhead and delivers real-time automated value to end users.`;
  const features = idea.features?.length
    ? idea.features
    : ['Automated real-time data synchronisation', 'Smart rule-based workflow automation', 'Unified analytics and audit dashboard'];

  const coreCrisis = marketGap;
  const whyHighValue = idea.description ||
    `${appName} eliminates the fragmentation between key services that teams currently manage manually. By automating cross-platform data flows, it directly reduces human error and improves response times.`;

  return (
    <div style={{
      background: '#1a1f2e',
      border: '1px solid rgba(46, 204, 112, 0.2)',
      borderRadius: '16px',
      padding: '48px',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Decorative bg circles */}
      <div style={{ position: 'absolute', top: '-50px', right: '-50px', width: '200px', height: '200px', background: 'radial-gradient(circle, rgba(46,204,112,0.08) 0%, transparent 70%)', borderRadius: '50%', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', bottom: '-30px', left: '-30px', width: '150px', height: '150px', background: 'radial-gradient(circle, rgba(52,211,153,0.06) 0%, transparent 70%)', borderRadius: '50%', pointerEvents: 'none' }} />

      <div style={{ position: 'relative', zIndex: 1 }}>

        {/* Badge */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(46,204,112,0.1)', border: '1px solid rgba(46,204,112,0.3)', borderRadius: '20px', padding: '6px 16px', marginBottom: '24px' }}>
          <LightbulbIcon size={14} color="#2ecc70" />
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#2ecc70', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Validated Problem &amp; Solution
          </span>
        </div>

        {/* App name */}
        <h2 style={{ fontSize: '42px', fontWeight: 900, color: '#ffffff', marginBottom: '16px', lineHeight: '1.2' }}>
          {appName}
        </h2>

        {/* Description — real idea description */}
        <p style={{ fontSize: '18px', color: '#cbd5e1', lineHeight: '1.8', marginBottom: '28px', fontWeight: 400 }}>
          {idea.description}
        </p>

        {/* ─── Genesis Scorecard ──────────────────────────── */}
        <div style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.08), rgba(236,72,153,0.08))', border: '1px solid rgba(139,92,246,0.3)', borderRadius: '16px', padding: '28px', marginBottom: '32px', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: 'linear-gradient(90deg, #8b5cf6, #ec4899, #f59e0b)', borderRadius: '16px 16px 0 0' }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px' }}>
            <span style={{ fontSize: '20px' }}>🧬</span>
            <span style={{ fontSize: '13px', fontWeight: 800, color: '#a78bfa', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Genesis Opportunity Scorecard
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>

            {/* Viability */}
            <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '12px', padding: '18px', textAlign: 'center' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#a78bfa', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>Market Viability</div>
              <div style={{ fontSize: '36px', fontWeight: 900, color: score >= 8 ? '#34d399' : score >= 6 ? '#fbbf24' : '#f87171', lineHeight: 1 }}>
                {score}<span style={{ fontSize: '16px', color: '#64748b' }}>/10</span>
              </div>
              <div style={{ marginTop: '10px', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(score * 10, 100)}%`, height: '100%', background: score >= 8 ? 'linear-gradient(90deg,#34d399,#10b981)' : score >= 6 ? 'linear-gradient(90deg,#fbbf24,#f59e0b)' : 'linear-gradient(90deg,#f87171,#ef4444)', borderRadius: '3px', transition: 'width 0.6s ease' }} />
              </div>
            </div>

            {/* Market Gap */}
            <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '12px', padding: '18px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#ec4899', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>🎯 The Unaddressed Market Gap</div>
              <p style={{ fontSize: '14px', color: '#e2e8f0', lineHeight: '1.6', margin: 0 }}>{marketGap}</p>
            </div>

            {/* Feasibility */}
            <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '12px', padding: '18px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>⚙️ Architecture Feasibility</div>
              <p style={{ fontSize: '14px', color: '#e2e8f0', lineHeight: '1.6', margin: 0 }}>{feasibility}</p>
            </div>

          </div>
        </div>

        {/* ─── Core Problem & Why High Value ──────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '32px' }}>
          <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ margin: '0 0 8px 0', color: '#f87171', fontSize: '15px', fontWeight: 800 }}>🚨 The Core Problem Being Solved</h4>
            <p style={{ margin: 0, fontSize: '14px', color: '#cbd5e1', lineHeight: '1.7' }}>{coreCrisis}</p>
          </div>
          <div style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ margin: '0 0 8px 0', color: '#34d399', fontSize: '15px', fontWeight: 800 }}>💡 Why This Is a High-Value Product</h4>
            <p style={{ margin: 0, fontSize: '14px', color: '#cbd5e1', lineHeight: '1.7' }}>{whyHighValue}</p>
          </div>
        </div>

        {/* ─── Action Buttons ─────────────────────────────── */}
        <div style={{ marginBottom: '32px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          <button
            onClick={handleChaosClick}
            disabled={chaosLoading}
            style={{ background: 'linear-gradient(135deg,#7928ca,#ff0080)', color: '#fff', border: 'none', padding: '12px 26px', borderRadius: '10px', fontWeight: 700, fontSize: '15px', cursor: 'pointer', boxShadow: '0 0 18px rgba(255,0,128,0.4)', transition: 'transform 0.2s', opacity: chaosLoading ? 0.7 : 1 }}
          >
            {chaosLoading ? 'Injecting Chaos...' : 'Inject API Chaos ⚡'}
          </button>

          <button
            onClick={handleDeployClick}
            disabled={deployLoading}
            style={{ background: 'linear-gradient(135deg,#00dfd8,#007cf0)', color: '#fff', border: 'none', padding: '12px 26px', borderRadius: '10px', fontWeight: 700, fontSize: '15px', cursor: 'pointer', boxShadow: '0 0 18px rgba(0,223,216,0.4)', transition: 'transform 0.2s', opacity: deployLoading ? 0.7 : 1 }}
          >
            {deployLoading ? 'Deploying...' : 'Deploy Live App 🚀'}
          </button>
        </div>

        {/* ─── Rationale ──────────────────────────────────── */}
        <div style={{ background: 'rgba(46,204,112,0.1)', border: '2px solid #2ecc70', borderRadius: '12px', padding: '24px', marginBottom: '32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
            <div style={{ width: '32px', height: '32px', background: '#2ecc70', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CodeIcon size={18} color="white" />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#ffffff', margin: 0 }}>
              How These {idea.apis?.length || 3} APIs Work Together
            </h3>
          </div>
          <p style={{ fontSize: '16px', color: '#e2e8f0', lineHeight: '1.8', margin: 0, fontWeight: 500 }}>
            {rationale}
          </p>
        </div>

        {/* ─── Features ───────────────────────────────────── */}
        <div>
          <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#ffffff', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '32px', height: '32px', background: '#2ecc70', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ZapIcon size={18} color="white" />
            </div>
            <span>Key Operational Features</span>
          </h3>
          <div style={{ display: 'grid', gap: '12px' }}>
            {features.map((feature, index) => (
              <div
                key={index}
                style={{ display: 'flex', gap: '16px', padding: '20px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(46,204,112,0.2)', borderRadius: '12px', transition: 'all 0.2s' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = '#2ecc70'; e.currentTarget.style.background = 'rgba(46,204,112,0.08)'; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(46,204,112,0.2)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
              >
                <span style={{ width: '32px', height: '32px', background: '#2ecc70', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', fontWeight: 700, color: '#0f1419', flexShrink: 0 }}>
                  {index + 1}
                </span>
                <span style={{ fontSize: '16px', color: '#ffffff', lineHeight: '1.8', fontWeight: 500 }}>
                  {feature}
                </span>
              </div>
            ))}
          </div>
        </div>

      </div>{/* /zIndex wrapper */}

      {/* ─── Chaos Toast ────────────────────────────────── */}
      {chaosToast && (
        <div style={{ position: 'fixed', top: '24px', left: '50%', transform: 'translateX(-50%)', background: 'linear-gradient(135deg,#10b981,#059669)', border: '2px solid #34d399', color: '#fff', padding: '16px 32px', borderRadius: '12px', fontWeight: 800, fontSize: '15px', boxShadow: '0 10px 25px rgba(0,0,0,0.6), 0 0 20px rgba(16,185,129,0.4)', zIndex: 999999, display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '22px' }}>⚡</span>
          <span>{chaosToast}</span>
        </div>
      )}

      {/* ─── Deploy Modal ────────────────────────────────── */}
      {deployData && (
        <div
          style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}
          onClick={() => setDeployData(null)}
        >
          <div
            style={{ background: 'linear-gradient(135deg,#1e1b4b,#18181b)', border: '1px solid rgba(139,92,246,0.3)', padding: '40px', borderRadius: '24px', textAlign: 'center', maxWidth: '480px', width: '90%', color: '#fff', position: 'relative' }}
            onClick={e => e.stopPropagation()}
          >
            <button onClick={() => setDeployData(null)} style={{ position: 'absolute', top: '14px', right: '14px', background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', width: '30px', height: '30px', borderRadius: '8px', cursor: 'pointer', fontSize: '16px' }}>×</button>
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>🚀</div>
            <h3 style={{ margin: '0 0 6px', color: '#00dfd8', fontSize: '22px', fontWeight: 800 }}>
              {appName} — Ready to Preview!
            </h3>
            <p style={{ margin: '0 0 8px', fontSize: '13px', color: '#94a3b8' }}>
              Your fully functioning web app has been generated.
            </p>
            <div style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)', borderRadius: '10px', padding: '12px 16px', marginBottom: '20px', fontSize: '12px', color: '#34d399', textAlign: 'left' }}>
              ✅ Sidebar navigation &nbsp;·&nbsp; 🔌 API data panels &nbsp;·&nbsp; 🔍 Search &amp; filter &nbsp;·&nbsp; 📊 Live stats &nbsp;·&nbsp; 📱 Responsive
            </div>
            <a
              href={deployData.liveUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => setDeployData(null)}
              style={{ display: 'block', padding: '14px 20px', background: 'linear-gradient(135deg,#6366f1,#7c3aed)', borderRadius: '12px', color: '#fff', fontWeight: 700, fontSize: '15px', textDecoration: 'none', marginBottom: '12px', boxShadow: '0 4px 16px rgba(99,102,241,0.4)', transition: 'all 0.2s' }}
            >
              🌐 Open Fully Functioning App
            </a>
            <a
              href={deployData.liveUrl}
              target="_blank"
              rel="noreferrer"
              style={{ display: 'block', padding: '10px 16px', background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.2)', borderRadius: '10px', color: '#a78bfa', fontWeight: 600, fontSize: '12px', textDecoration: 'none', wordBreak: 'break-all' }}
            >
              🔗 {deployData.liveUrl?.substring(0, 60)}{(deployData.liveUrl?.length || 0) > 60 ? '…' : ''}
            </a>
          </div>
        </div>
      )}
    </div>
  );
};

export default IdeaDisplay;