import {
  BadgeCheck,
  BookOpen,
  FileText,
  Globe,
  Handshake,
  Lock,
  Mail,
  MapPin,
  Scale,
  ShieldCheck,
} from 'lucide-react';

function LegalOwnershipPage({ ownerClaim }) {
  const year = new Date().getFullYear();

  const protectedAssets = [
    {
      icon: FileText,
      title: 'Website design and layout',
      description:
        'Every page, tab, panel arrangement, button, and spacing decision is original and belongs to the owner.',
    },
    {
      icon: BookOpen,
      title: 'Written content and text',
      description:
        'All descriptions, labels, instructions, and messages written on this website are protected original writing.',
    },
    {
      icon: Globe,
      title: 'The Doer name and brand',
      description:
        'The name "Doer", the product idea, and all related branding belong to the owner and cannot be copied.',
    },
    {
      icon: Lock,
      title: 'Code and animations',
      description:
        'All the React code, CSS styling, and visual animations are original technical work protected by copyright.',
    },
  ];

  const usageRules = [
    {
      allowed: true,
      text: 'You can browse and use the website as a normal visitor.',
    },
    {
      allowed: true,
      text: 'You can share the website link with other people.',
    },
    {
      allowed: true,
      text: 'You can contact the owner to ask about working together.',
    },
    {
      allowed: false,
      text: 'You cannot copy, download, or reuse the code or design without permission.',
    },
    {
      allowed: false,
      text: 'You cannot sell or claim this work as your own.',
    },
    {
      allowed: false,
      text: 'You cannot use the Doer name or logo for your own products.',
    },
  ];

  return (
    <div className="legal-page">

      {/* ── Hero ─────────────────────────────────── */}
      <div className="legal-hero">
        <div className="legal-hero-badge">
          <ShieldCheck size={14} />
          <span>Official ownership notice</span>
        </div>
        <h2 className="legal-hero-name">{ownerClaim.ownerName}</h2>
        <p className="legal-hero-tagline">
          This website — its design, code, name, and content — is fully owned and protected under copyright law.
        </p>
        <div className="legal-hero-meta">
          <span className="legal-meta-pill">
            <MapPin size={12} />
            {ownerClaim.jurisdiction}
          </span>
          <span className="legal-meta-pill">
            <BadgeCheck size={12} />
            Copyright {year}
          </span>
          <span className="legal-meta-pill">
            <Scale size={12} />
            All rights reserved
          </span>
        </div>
      </div>

      {/* ── Owner Details ─────────────────────────── */}
      <section className="legal-section">
        <div className="legal-section-label">
          <ShieldCheck size={14} />
          <span>Owner Details</span>
        </div>
        <div className="legal-owner-block">
          <p className="legal-public-notice">{ownerClaim.publicNotice}</p>
          <div className="legal-detail-row">
            <div className="legal-detail-item">
              <span className="legal-detail-key">Full name</span>
              <strong className="legal-detail-val">{ownerClaim.ownerName}</strong>
            </div>
            <div className="legal-detail-item">
              <span className="legal-detail-key">Product name</span>
              <strong className="legal-detail-val">{ownerClaim.studioName || 'Doer'}</strong>
            </div>
            <div className="legal-detail-item">
              <span className="legal-detail-key">Registered in</span>
              <strong className="legal-detail-val">{ownerClaim.jurisdiction}</strong>
            </div>
            <div className="legal-detail-item">
              <span className="legal-detail-key">Protection type</span>
              <strong className="legal-detail-val">Copyright</strong>
            </div>
          </div>
          <div className="legal-proof-block">
            <Lock size={13} />
            <p>
              <strong>Proof of ownership:</strong> {ownerClaim.proofReference}
            </p>
          </div>
        </div>
      </section>

      {/* ── What Is Protected ─────────────────────── */}
      <section className="legal-section">
        <div className="legal-section-label">
          <FileText size={14} />
          <span>What we own</span>
        </div>
        <p className="legal-section-intro">
          The following parts of this website are original works and are fully protected.
          Nobody can copy, reuse, or sell them without written permission from the owner.
        </p>
        <div className="legal-assets-grid">
          {protectedAssets.map((asset) => {
            const Icon = asset.icon;
            return (
              <div className="legal-asset-card" key={asset.title}>
                <div className="legal-asset-icon">
                  <Icon size={16} />
                </div>
                <div>
                  <strong>{asset.title}</strong>
                  <p>{asset.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Usage Rules ───────────────────────────── */}
      <section className="legal-section">
        <div className="legal-section-label">
          <Scale size={14} />
          <span>What you can and cannot do</span>
        </div>
        <p className="legal-section-intro">
          Here are the simple rules for anyone visiting this website.
        </p>
        <div className="legal-rules-list">
          {usageRules.map((rule, i) => (
            <div
              className={`legal-rule-item ${rule.allowed ? 'legal-rule-allowed' : 'legal-rule-denied'}`}
              key={i}
            >
              <span className="legal-rule-dot" />
              <p>{rule.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Contact ───────────────────────────────── */}
      <section className="legal-section">
        <div className="legal-section-label">
          <Handshake size={14} />
          <span>Want to work together?</span>
        </div>
        <div className="legal-contact-block">
          <p>
            If you want to use anything from this website, buy a licence, or discuss a business
            collaboration, please reach out directly to the owner. We are open to conversations.
          </p>
          {ownerClaim.contactEmail ? (
            <a
              className="legal-contact-link"
              href={`mailto:${ownerClaim.contactEmail}`}
            >
              <Mail size={14} />
              {ownerClaim.contactEmail}
            </a>
          ) : (
            <p className="legal-contact-hint">
              Contact information will be added here soon.
            </p>
          )}
        </div>
      </section>

      {/* ── Footer notice ─────────────────────────── */}
      <div className="legal-footer">
        <p>
          © {year} {ownerClaim.ownerName}. All content, code, design, and branding on this
          website are original works protected by copyright law in {ownerClaim.jurisdiction}.
          Unauthorized copying or use is not allowed.
        </p>
      </div>

    </div>
  );
}

export default LegalOwnershipPage;
