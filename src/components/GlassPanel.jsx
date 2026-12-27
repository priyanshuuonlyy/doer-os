import { motion } from 'framer-motion';

function GlassPanel({
  children,
  className = '',
  delay = 0,
  title,
  eyebrow,
  actions,
  staticSurface = false,
}) {
  const header = (title || eyebrow || actions) ? (
    <div className="panel-header">
      <div>
        {eyebrow ? <p className="panel-eyebrow">{eyebrow}</p> : null}
        {title ? <h2 className="panel-title">{title}</h2> : null}
      </div>
      {actions ? <div className="panel-actions">{actions}</div> : null}
    </div>
  ) : null;

  if (staticSurface) {
    return (
      <section className={`glass-panel ${className}`.trim()}>
        {header}
        {children}
      </section>
    );
  }

  return (
    <motion.section
      animate={{ opacity: 1, y: 0 }}
      className={`glass-panel ${className}`.trim()}
      initial={{ opacity: 0, y: 18 }}
      transition={{ duration: 0.5, ease: [0.2, 0.9, 0.2, 1], delay }}
    >
      {header}
      {children}
    </motion.section>
  );
}

export default GlassPanel;
