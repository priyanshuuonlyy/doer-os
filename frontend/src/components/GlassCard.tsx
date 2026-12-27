import React from 'react';

interface GlassCardProps {
  children: React.ReactNode;
}

const GlassCard: React.FC<GlassCardProps> = ({ children }) => {
  return <div className="glass-panel p-4 rounded-3xl">{children}</div>;
};

export default GlassCard;
