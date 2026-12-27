import React from 'react';
import { motion } from 'framer-motion';
import { durations, easing } from '../anim.js';

export function ChatBubble({ role, children, index }) {
  const isUser = role === 'user';
  return (
    <motion.div
      className={`chat-bubble ${isUser ? 'chat-bubble-user' : 'chat-bubble-ai'}`.trim()}
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: easing.soft, delay: index * 0.02 }}
      layout
    >
      {children}
    </motion.div>
  );
}

export function TypingDots() {
  return (
    <motion.div
      className="typing-dots"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: durations.base, ease: easing.standard, repeat: Infinity, repeatType: 'reverse' }}
    >
      <span />
      <span />
      <span />
    </motion.div>
  );
}

export function SendButton({ onClick, disabled, children }) {
  return (
    <motion.button
      className="source-action"
      type="submit"
      disabled={disabled}
      whileTap={{ scale: 0.97 }}
      whileHover={{ y: -1 }}
      transition={{ duration: durations.fast, ease: easing.soft }}
      onClick={onClick}
    >
      {children}
    </motion.button>
  );
}
