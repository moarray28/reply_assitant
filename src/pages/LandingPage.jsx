import Link from 'next/link'

const frustrations = [
  { label: 'Long wait times', value: 49 },
  { label: 'Unhelpful or unempathetic service', value: 46 },
  { label: 'Repeated explanations or transfers', value: 41 },
  { label: 'Difficulty reaching a human', value: 40 },
]

function BrandMark() {
  return <span className="brand-mark" aria-hidden="true">cx</span>
}

function WorkflowPreview() {
  return (
    <div className="landing-preview-wrap" aria-label="Illustrative product workflow preview">
      <div className="landing-orbit landing-orbit-one" />
      <div className="landing-orbit landing-orbit-two" />
      <article className="landing-preview-card">
        <div className="preview-topline">
          <span className="preview-brand"><span className="preview-brand-icon">✳</span> GlowCare <span className="preview-divider">/</span> Draft workspace</span>
          <span className="preview-fake-status"><i /> Human review</span>
        </div>
        <div className="preview-content">
          <div className="preview-case-label">FICTIONAL EXAMPLE <span>·</span> ORDER ISSUE</div>
          <div className="preview-customer">
            <span className="preview-avatar">C</span>
            <p>“My order arrived damaged. What can I do?”</p>
          </div>
          <div className="preview-evidence">
            <div className="preview-evidence-icon">↗</div>
            <div><span>RETRIEVED POLICY</span><strong>Damaged items <em>· v2</em></strong></div>
            <span className="preview-match">Current</span>
          </div>
          <div className="preview-draft">
            <div className="preview-draft-heading"><span className="preview-ai-mark">✳</span> Suggested response <span className="preview-editable">Editable</span></div>
            <p>I’m sorry your order arrived damaged. I can help you check the next steps under our damaged-item policy.</p>
            <div className="preview-citation"><span>↳</span> Damaged items · v2 · paragraph 1</div>
          </div>
          <div className="preview-actions"><span>Review evidence</span><span className="preview-approve">Edit draft <b>→</b></span></div>
        </div>
      </article>
      <div className="landing-preview-note"><span className="preview-note-dot" /> One grounded draft. A person makes the call.</div>
    </div>
  )
}

export default function LandingPage() {
  return (
    <main className="landing-page">
      <header className="landing-nav">
        <Link href="/" className="landing-brand" aria-label="CX Reply Assistant home">
          <BrandMark /><span>CX Reply Assistant</span>
        </Link>
        <nav className="landing-nav-links" aria-label="Page navigation">
          <a href="#why">Why it matters</a>
          <a href="#workflow">How it works</a>
          <a href="#evidence">Evidence</a>
        </nav>
        <Link href="/login" className="landing-signin">Team sign in <span>↗</span></Link>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-kicker"><span /> HUMAN-LED · POLICY-GROUNDED</div>
          <h1>Helpful replies.<br /><span>Backed by policy.</span></h1>
          <p>Find the right brand guidance, see the evidence, and shape a response your team can stand behind.</p>
          <div className="landing-hero-actions">
            <a className="landing-primary-cta" href="#workflow">See how it works <span>↓</span></a>
            <Link className="landing-secondary-cta" href="/login">Sign in to workspace <span>↗</span></Link>
          </div>
          <div className="landing-promise"><span>✓</span> AI drafts. Employees review and decide. Nothing is sent.</div>
        </div>
        <WorkflowPreview />
      </section>

      <section className="landing-research" id="why">
        <div className="landing-section-heading">
          <div><p className="landing-eyebrow">THE SERVICE GAP</p><h2>Good service gets hard<br />when the queue gets real.</h2></div>
          <p>Customers want a clear answer. Agents need the right policy at hand. These survey findings show where support experiences can break down.</p>
        </div>
        <div className="landing-research-grid">
          <div className="landing-chart-card">
            <div className="landing-chart-title"><div><span>CONSUMER SURVEY</span><h3>Common service frustrations</h3></div><span className="landing-chart-tag">2024 study</span></div>
            <div className="landing-bars" role="img" aria-label="Surveyed consumers reporting customer service frustrations: long wait times 49 percent, unhelpful service 46 percent, repeated explanations or transfers 41 percent, difficulty reaching a human 40 percent.">
              {frustrations.map((item) => (
                <div className="landing-bar-row" key={item.label}>
                  <div className="landing-bar-label"><span>{item.label}</span><strong>{item.value}%</strong></div>
                  <div className="landing-bar-track"><i style={{ width: `${item.value * 2}%` }} /></div>
                </div>
              ))}
            </div>
            <p className="landing-chart-source">Top-five frustrations selected by consumers in a Capgemini Research Institute survey of 9,500 people, Nov–Dec 2024. <a href="https://www.capgemini.com/wp-content/uploads/2025/03/20th-March-Customer-service-transformation-CRI_Final.pdf" target="_blank" rel="noreferrer">Read the report ↗</a></p>
          </div>
          <aside className="landing-stat-card">
            <div className="landing-stat-spark" aria-hidden="true"><svg viewBox="0 0 260 96" fill="none"><path d="M3 75C31 69 36 78 59 55C79 35 91 55 112 43C132 31 141 47 164 28C185 11 203 32 220 17C235 5 247 13 258 4" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><path d="M3 91H258" stroke="currentColor" strokeOpacity=".18" strokeDasharray="3 6"/></svg></div>
            <p className="landing-eyebrow">THE WORK BEHIND THE CONVERSATION</p>
            <div className="landing-big-stat">46<span>%</span></div>
            <p className="landing-stat-copy">of service representatives’ average week is spent working with customers.</p>
            <p className="landing-stat-source">Salesforce State of Service, 7th edition · survey of 6,500 service professionals, 2025. <a href="https://www.salesforce.com/service/resources/state-of-service-report/" target="_blank" rel="noreferrer">Source ↗</a></p>
          </aside>
        </div>
        <p className="landing-research-disclaimer">These are industry survey findings, not CX Reply Assistant performance results. The product focuses on policy lookup and response preparation; it does not claim to solve wait times or customer outcomes.</p>
      </section>

      <section className="landing-workflow" id="workflow">
        <div className="landing-section-heading landing-workflow-heading">
          <div><p className="landing-eyebrow">A BETTER WAY TO PREPARE A REPLY</p><h2>Evidence first.<br />Human at the center.</h2></div>
          <p>Move from a customer question to a reviewable response sample, with the policy trail visible at every step.</p>
        </div>
        <div className="landing-steps">
          <article><span className="landing-step-number">01</span><div className="landing-step-icon">⌕</div><h3>Understand the request</h3><p>Rank the likely intent and identify details that need care.</p></article>
          <div className="landing-step-connector">→</div>
          <article><span className="landing-step-number">02</span><div className="landing-step-icon">▤</div><h3>Find current guidance</h3><p>Search the right brand’s policies and show cited passages.</p></article>
          <div className="landing-step-connector">→</div>
          <article><span className="landing-step-number">03</span><div className="landing-step-icon">✳</div><h3>Draft or abstain</h3><p>Prepare a chat reply, email, or phone script when evidence is strong.</p></article>
          <div className="landing-step-connector">→</div>
          <article><span className="landing-step-number">04</span><div className="landing-step-icon">✓</div><h3>Employee reviews</h3><p>Edit and save the internal sample. Customer contact stays with the team.</p></article>
        </div>
      </section>

      <section className="landing-principles" id="evidence">
        <div className="landing-principle-main"><p className="landing-eyebrow">BUILT FOR TRACEABLE DECISIONS</p><h2>Know what the draft<br />was based on.</h2><p>Each response sample can surface its policy source and version, so an employee can inspect the evidence before deciding what to use.</p><a href="#workflow">Follow the evidence trail <span>→</span></a></div>
        <div className="landing-principle-list">
          <div><span>01</span><p><strong>Brand-scoped retrieval</strong><small>Keep each brand’s policy context in its own lane.</small></p><i>↗</i></div>
          <div><span>02</span><p><strong>Visible citations</strong><small>Review the source passages alongside the draft.</small></p><i>↗</i></div>
          <div><span>03</span><p><strong>Human approval</strong><small>People edit, approve, and own the final response.</small></p><i>↗</i></div>
          <div><span>04</span><p><strong>Auditable activity</strong><small>Record sources and review decisions for evaluation.</small></p><i>↗</i></div>
        </div>
      </section>

      <footer className="landing-footer">
        <Link href="/" className="landing-brand"><BrandMark /><span>CX Reply Assistant</span></Link>
        <p>Policy-grounded response preparation for support teams.</p>
        <Link href="/login" className="landing-footer-link">Employee sign in <span>↗</span></Link>
      </footer>
    </main>
  )
}
