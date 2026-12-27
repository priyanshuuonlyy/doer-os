export const easing = {
  standard: [0.22, 1, 0.36, 1],
  soft: [0.16, 1, 0.3, 1],
  snap: [0.32, 1.24, 0.44, 1],
};

export const durations = {
  fast: 0.16,
  base: 0.28,
  slow: 0.45,
};

export const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: durations.base, ease: easing.standard, delay },
});

export const scalePop = {
  initial: { opacity: 0, scale: 0.94 },
  animate: { opacity: 1, scale: 1 },
  transition: { duration: durations.base, ease: easing.snap },
};

export const springs = {
  hover: { type: 'spring', stiffness: 280, damping: 18, mass: 0.9 },
  press: { type: 'spring', stiffness: 340, damping: 22, mass: 0.9 },
  soft: { type: 'spring', stiffness: 140, damping: 18, mass: 1 },
  snap: { type: 'spring', stiffness: 420, damping: 30, mass: 0.8 },
};
