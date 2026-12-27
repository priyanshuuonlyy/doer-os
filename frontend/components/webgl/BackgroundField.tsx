export function BackgroundField() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 opacity-70">
      <div className="absolute left-[12%] top-[18%] h-64 w-64 rounded-full bg-cyan/10 blur-3xl" />
      <div className="absolute bottom-[8%] right-[16%] h-72 w-72 rounded-full bg-teal/10 blur-3xl" />
    </div>
  );
}
