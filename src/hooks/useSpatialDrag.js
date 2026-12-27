import { useMotionValue, useSpring, useTransform } from 'framer-motion';
import { useEffect } from 'react';

export function useSpatialDrag({ damping = 20, stiffness = 150, mass = 1 } = {}) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const z = useMotionValue(0);

  const springX = useSpring(x, { damping, stiffness, mass });
  const springY = useSpring(y, { damping, stiffness, mass });
  const springZ = useSpring(z, { damping: 10, stiffness: 300, mass: 0.5 });

  const scale = useTransform(springZ, [0, 100], [1, 1.1]);

  useEffect(() => {
    let isDragging = false;
    let startX = 0;
    let startY = 0;

    const handlePointerDown = (e) => {
      if (e.target.closest('.spatial-window')) {
        isDragging = true;
        startX = e.clientX - x.get();
        startY = e.clientY - y.get();
        z.set(50); // Pop out when grabbed
      }
    };

    const handlePointerMove = (e) => {
      if (!isDragging) return;
      x.set(e.clientX - startX);
      y.set(e.clientY - startY);
    };

    const handlePointerUp = () => {
      if (isDragging) {
        isDragging = false;
        z.set(0); // Settle back
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [x, y, z]);

  return { x: springX, y: springY, scale };
}
