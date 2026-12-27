import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

function CursorHalo() {
  const initialX = typeof window === 'undefined' ? 0 : window.innerWidth * 0.52;
  const initialY = typeof window === 'undefined' ? 0 : window.innerHeight * 0.34;

  const cursorX = useMotionValue(initialX);
  const cursorY = useMotionValue(initialY);
  const coreX = useSpring(cursorX, { stiffness: 800, damping: 35, mass: 0.3 });
  const coreY = useSpring(cursorY, { stiffness: 800, damping: 35, mass: 0.3 });
  const coronaX = useSpring(cursorX, { stiffness: 400, damping: 28, mass: 0.5 });
  const coronaY = useSpring(cursorY, { stiffness: 400, damping: 28, mass: 0.5 });
  const tailX = useSpring(cursorX, { stiffness: 140, damping: 22, mass: 0.8 });
  const tailY = useSpring(cursorY, { stiffness: 140, damping: 22, mass: 0.8 });
  const dustX = useSpring(cursorX, { stiffness: 90, damping: 20, mass: 1.0 });
  const dustY = useSpring(cursorY, { stiffness: 90, damping: 20, mass: 1.0 });
  const [isVisible, setIsVisible] = useState(true);
  const [isInteractive, setIsInteractive] = useState(false);

  const trailRotate = useTransform([tailX, tailY], ([x, y]) => {
    const viewportX = typeof window === 'undefined' ? 0 : window.innerWidth / 2;
    const viewportY = typeof window === 'undefined' ? 0 : window.innerHeight / 2;
    const angle = Math.atan2(y - viewportY, x - viewportX) * (180 / Math.PI);

    return angle + 145;
  });

  const dustRotate = useTransform([dustX, dustY], ([x, y]) => {
    const viewportX = typeof window === 'undefined' ? 0 : window.innerWidth / 2;
    const viewportY = typeof window === 'undefined' ? 0 : window.innerHeight / 2;
    const angle = Math.atan2(y - viewportY, x - viewportX) * (180 / Math.PI);

    return angle + 180;
  });

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    let lastTarget = null;
    let lastInteractive = false;

    function updateInteractive(target) {
      if (!(target instanceof Element) || target === lastTarget) {
        return;
      }
      lastTarget = target;
      const next = Boolean(
        target.closest('button, a, input, textarea, select, iframe, [role="button"]'),
      );
      if (next !== lastInteractive) {
        lastInteractive = next;
        setIsInteractive(next);
      }
    }

    function updatePosition(clientX, clientY, target) {
      if (typeof clientX !== 'number' || typeof clientY !== 'number') {
        return;
      }
      if (document.body.classList.contains('gesture-scrolling-active')) {
        return;
      }
      cursorX.set(clientX);
      cursorY.set(clientY);
      setIsVisible(true);
      updateInteractive(target);
    }

    function handlePointerMove(event) {
      updatePosition(event.clientX, event.clientY, event.target);
    }

    function handleMouseMove(event) {
      updatePosition(event.clientX, event.clientY, event.target);
    }

    function handleDocumentLeave() {
      setIsVisible(false);
      lastTarget = null;
      if (lastInteractive) {
        lastInteractive = false;
        setIsInteractive(false);
      }
    }

    function handlePointerOver(event) {
      if (document.body.classList.contains('gesture-scrolling-active')) {
        return;
      }
      updateInteractive(event.target);
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleDocumentLeave);
    window.addEventListener('pointerover', handlePointerOver, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleDocumentLeave);
      window.removeEventListener('pointerover', handlePointerOver);
    };
  }, [cursorX, cursorY]);

  const haloNode = (
    <div
      aria-hidden="true"
      className={`solar-cursor-field ${isVisible ? 'solar-cursor-field-visible' : ''}`.trim()}
    >
      <motion.div
        className={`solar-cursor-tail ${isInteractive ? 'solar-cursor-tail-active' : ''}`.trim()}
        style={{
          x: tailX,
          y: tailY,
          translateX: '-50%',
          translateY: '-50%',
          rotate: trailRotate,
        }}
      />
      <motion.div
        className={`solar-cursor-dust ${isInteractive ? 'solar-cursor-dust-active' : ''}`.trim()}
        style={{
          x: dustX,
          y: dustY,
          translateX: '-50%',
          translateY: '-50%',
          rotate: dustRotate,
        }}
      />
      <motion.div
        className={`solar-cursor-corona ${isInteractive ? 'solar-cursor-corona-active' : ''}`.trim()}
        style={{
          x: coronaX,
          y: coronaY,
          translateX: '-50%',
          translateY: '-50%',
        }}
      />
      <motion.div
        className={`solar-cursor-core ${isInteractive ? 'solar-cursor-core-active' : ''}`.trim()}
        style={{
          x: coreX,
          y: coreY,
          translateX: '-50%',
          translateY: '-50%',
        }}
      />
      <motion.div
        className="solar-cursor-lens"
        style={{
          x: coreX,
          y: coreY,
          translateX: '-50%',
          translateY: '-50%',
          pointerEvents: 'none',
          mixBlendMode: 'color-dodge',
          boxShadow: 'inset 0 0 20px rgba(255,255,255,0.5), 0 0 40px rgba(255, 255, 255, 0.2)',
        }}
      />
    </div>
  );

  if (typeof document === 'undefined') {
    return haloNode;
  }

  return createPortal(haloNode, document.body);
}

export default CursorHalo;
